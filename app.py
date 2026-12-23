import json
import os
import secrets
from authlib.integrations.flask_client import OAuth
from dotenv import load_dotenv
from flask import Flask, Response, jsonify, render_template, redirect, stream_with_context, url_for, request
from flask_login import LoginManager, login_user, logout_user, login_required
from flask_login import current_user
from werkzeug.middleware.proxy_fix import ProxyFix
from services.groq_service import get_krishna_response, stream_krishna_response
from services.shloka_service import get_daily_shloka
from models.chat import Chat
from models.conversation import Conversation
from models.reflection import Reflection
from models.user import db, User

load_dotenv()


app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "krishnai_dev_secret")

# Use PostgreSQL on production (set DATABASE_URL in Vercel / Render)
# On Vercel serverless, root filesystem is read-only, so fall back to /tmp SQLite
default_sqlite = "sqlite:////tmp/database.db" if os.environ.get("VERCEL") else "sqlite:///database.db"
database_url = os.environ.get("DATABASE_URL") or default_sqlite
# Some providers give postgres:// URLs but SQLAlchemy needs postgresql://
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql://", 1)
app.config["SQLALCHEMY_DATABASE_URI"] = database_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db.init_app(app)

login_manager = LoginManager()
login_manager.login_view = "login"
login_manager.init_app(app)

oauth = OAuth(app)
google_client_id = os.environ.get("GOOGLE_CLIENT_ID")
google_client_secret = os.environ.get("GOOGLE_CLIENT_SECRET")
google_oauth_enabled = bool(google_client_id and google_client_secret)

if google_oauth_enabled:
    oauth.register(
        name="google",
        client_id=google_client_id,
        client_secret=google_client_secret,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )


def _unique_username(base_name, email):
    candidate = "".join(ch for ch in (base_name or "").strip() if ch.isalnum() or ch in ("_", "-", "."))
    if not candidate:
        candidate = email.split("@")[0]
    candidate = candidate[:80]
    username = candidate
    suffix = 1
    while User.query.filter_by(username=username).first():
        username = f"{candidate}_{suffix}"
        suffix += 1
    return username

@login_manager.user_loader
def load_user(user_id):
    return db.session.get(User, int(user_id))

@app.route("/")
def home():
    if current_user.is_authenticated:
        return redirect(url_for("dashboard"))
    return redirect(url_for("login"))

def _auto_title(message):
    clean = " ".join((message or "").split())
    if not clean:
        return "New Chat"
    return (clean[:36].rstrip() + "…") if len(clean) > 36 else clean


@app.route("/signup", methods=["GET", "POST"])
def signup():
    error = None
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        email = request.form.get("email", "").strip()
        password = request.form.get("password", "")
        if not username or not email or not password:
            error = "Please fill in all fields."
        elif User.query.filter_by(username=username).first():
            error = "That username is already taken."
        elif User.query.filter_by(email=email).first():
            error = "An account with that email already exists."
        else:
            user = User(username=username, email=email)
            user.set_password(password)
            db.session.add(user)
            db.session.commit()
            return redirect(url_for("login"))
    return render_template("signup.html", error=error, google_enabled=google_oauth_enabled)

@app.route("/login", methods=["GET", "POST"])
def login():
    error = request.args.get("error")
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        user = User.query.filter_by(username=username).first()
        if user and user.check_password(password):
            login_user(user)
            return redirect(url_for("dashboard"))
        error = "Invalid username or password."
    return render_template("login.html", error=error, google_enabled=google_oauth_enabled)


@app.route("/auth/google")
def google_login():
    if not google_oauth_enabled:
        return redirect(url_for("login", error="Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your .env file."))
    redirect_uri = url_for("google_callback", _external=True)
    return oauth.google.authorize_redirect(redirect_uri)


@app.route("/auth/google/callback")
def google_callback():
    if not google_oauth_enabled:
        return redirect(url_for("login", error="Google Sign-In is not configured."))
    try:
        token = oauth.google.authorize_access_token()
        user_info = token.get("userinfo")
        if not user_info:
            user_info = oauth.google.userinfo()
    except Exception:
        return redirect(url_for("login", error="Google Sign-In failed or was cancelled. Please try again."))

    email = (user_info or {}).get("email", "").strip().lower()
    email_verified = (user_info or {}).get("email_verified", False)
    if not email or not email_verified:
        return redirect(url_for("login", error="Could not verify your Google email address."))

    user = User.query.filter_by(email=email).first()
    if not user:
        display_name = (user_info or {}).get("name") or email.split("@")[0]
        user = User(
            username=_unique_username(display_name, email),
            email=email,
        )
        user.set_password(secrets.token_urlsafe(32))
        db.session.add(user)
        db.session.commit()

    login_user(user)
    return redirect(url_for("dashboard"))

@app.route("/logout")
@login_required
def logout():
    logout_user()
    return redirect(url_for("login"))

@app.route("/chat", methods=["GET", "POST"])
@login_required
def chat():
    conversations = Conversation.query.filter_by(user_id=current_user.id).order_by(Conversation.created_at).all()

    # Pick conversation: from query param, or the latest one, or create a default
    conv_id = request.args.get("conv_id", type=int)
    selected_conv = None

    if conv_id:
        selected_conv = Conversation.query.filter_by(id=conv_id, user_id=current_user.id).first()

    if not selected_conv and conversations:
        selected_conv = conversations[-1]

    if not selected_conv:
        # Auto-create first conversation
        selected_conv = Conversation(user_id=current_user.id, title="First Chat")
        db.session.add(selected_conv)
        db.session.commit()
        conversations = [selected_conv]

    if request.method == "POST":
        user_message = request.form.get("message", "").strip()
        if user_message:
            recent = (
                Chat.query.filter_by(conversation_id=selected_conv.id)
                .order_by(Chat.id.desc())
                .limit(6)
                .all()
            )
            history = [
                {"user_message": c.user_message, "ai_response": c.ai_response}
                for c in reversed(recent)
            ]
            ai_response = get_krishna_response(user_message, history=history)

            new_chat = Chat(
                user_id=current_user.id,
                conversation_id=selected_conv.id,
                user_message=user_message,
                ai_response=ai_response
            )
            if selected_conv.title in ("First Chat", "New Chat") and not recent:
                selected_conv.title = _auto_title(user_message)
            db.session.add(new_chat)
            db.session.commit()
        return redirect(url_for("chat", conv_id=selected_conv.id))

    chats = Chat.query.filter_by(conversation_id=selected_conv.id).order_by(Chat.id).all()
    return render_template(
        "chat.html",
        chats=chats,
        conversations=list(reversed(conversations)),
        selected_conv=selected_conv.id,
        selected_conv_title=selected_conv.title
    )


@app.route("/api/conversations", methods=["POST"])
@login_required
def api_create_conversation():
    payload = request.get_json(silent=True) or {}
    title = (payload.get("title") or "").strip() or "New Chat"
    conv = Conversation(user_id=current_user.id, title=title[:100])
    db.session.add(conv)
    db.session.commit()
    return jsonify({"id": conv.id, "title": conv.title}), 201


@app.route("/api/conversations/<int:conv_id>", methods=["DELETE"])
@login_required
def api_delete_conversation(conv_id):
    conv = Conversation.query.filter_by(id=conv_id, user_id=current_user.id).first()
    if not conv:
        return jsonify({"error": "Conversation not found."}), 404
    Chat.query.filter_by(conversation_id=conv_id).delete()
    db.session.delete(conv)
    db.session.commit()
    return jsonify({"ok": True})


@app.route("/api/conversations/<int:conv_id>/messages", methods=["GET"])
@login_required
def api_get_messages(conv_id):
    conv = Conversation.query.filter_by(id=conv_id, user_id=current_user.id).first()
    if not conv:
        return jsonify({"error": "Conversation not found."}), 404
    chats = Chat.query.filter_by(conversation_id=conv.id).order_by(Chat.id).all()
    return jsonify({
        "id": conv.id,
        "title": conv.title,
        "messages": [
            {
                "id": c.id,
                "user_message": c.user_message,
                "ai_response": c.ai_response,
            }
            for c in chats
        ],
    })


@app.route("/api/chat/stream", methods=["POST"])
@login_required
def api_chat_stream():
    payload = request.get_json(silent=True) or {}
    user_message = (payload.get("message") or "").strip()
    conv_id = payload.get("conversation_id")

    if not user_message:
        return jsonify({"error": "Message cannot be empty."}), 400

    conv = None
    if conv_id is not None:
        conv = Conversation.query.filter_by(id=conv_id, user_id=current_user.id).first()
    if not conv:
        conv = Conversation(user_id=current_user.id, title=_auto_title(user_message))
        db.session.add(conv)
        db.session.commit()

    recent = (
        Chat.query.filter_by(conversation_id=conv.id)
        .order_by(Chat.id.desc())
        .limit(6)
        .all()
    )
    history = [
        {"user_message": c.user_message, "ai_response": c.ai_response}
        for c in reversed(recent)
    ]

    user_id = current_user.id
    target_conv_id = conv.id
    should_retitle = (not recent) and (conv.title in ("First Chat", "New Chat"))
    new_title = _auto_title(user_message) if should_retitle else conv.title

    def sse(event_type, data):
        return f"event: {event_type}\ndata: {json.dumps(data)}\n\n"

    def generate():
        yield sse("meta", {"conversation_id": target_conv_id, "title": new_title})
        chunks = []
        try:
            for delta in stream_krishna_response(user_message, history=history):
                chunks.append(delta)
                yield sse("token", {"text": delta})
        except Exception as exc:
            yield sse("error", {"message": str(exc) or "Could not reach Groq right now. Please try again."})
            return

        full_response = "".join(chunks).strip()
        if not full_response:
            yield sse("error", {"message": "Received an empty response. Please try again."})
            return

        new_chat = Chat(
            user_id=user_id,
            conversation_id=target_conv_id,
            user_message=user_message,
            ai_response=full_response,
        )
        db.session.add(new_chat)
        if should_retitle:
            c_obj = db.session.get(Conversation, target_conv_id)
            if c_obj:
                c_obj.title = new_title
        db.session.commit()

        yield sse("done", {
            "chat_id": new_chat.id,
            "conversation_id": target_conv_id,
            "title": new_title,
        })

    return Response(
        stream_with_context(generate()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.route("/new-conversation", methods=["POST"])
@login_required
def new_conversation():
    title = request.form.get("title", "").strip() or "New Chat"
    conv = Conversation(user_id=current_user.id, title=title)
    db.session.add(conv)
    db.session.commit()
    return redirect(url_for("chat", conv_id=conv.id))


@app.route("/delete-conversation/<int:conv_id>", methods=["POST"])
@login_required
def delete_conversation(conv_id):
    conv = Conversation.query.filter_by(id=conv_id, user_id=current_user.id).first()
    if conv:
        Chat.query.filter_by(conversation_id=conv_id).delete()
        db.session.delete(conv)
        db.session.commit()
    return redirect(url_for("chat"))


@app.route("/daily-shloka")
@login_required
def daily_shloka():
    shloka = get_daily_shloka()
    return render_template("daily_shloka.html", shloka=shloka)

@app.route("/reflection", methods=["GET", "POST"])
@login_required
def reflection():
    if request.method == "POST":
        r = Reflection(
            user_id=current_user.id,
            content=request.form["content"]
        )
        db.session.add(r)
        db.session.commit()
        return redirect(url_for("reflection"))
    reflections = Reflection.query.filter_by(user_id=current_user.id).order_by(Reflection.id.desc()).all()
    return render_template("reflection.html", reflections=reflections)


@app.route("/reflection/delete/<int:reflection_id>", methods=["POST"])
@login_required
def delete_reflection(reflection_id):
    r = Reflection.query.filter_by(id=reflection_id, user_id=current_user.id).first()
    if r:
        db.session.delete(r)
        db.session.commit()
    return redirect(url_for("reflection"))


@app.route("/reflection/edit/<int:reflection_id>", methods=["POST"])
@login_required
def edit_reflection(reflection_id):
    r = Reflection.query.filter_by(id=reflection_id, user_id=current_user.id).first()
    if r:
        new_content = request.form.get("content", "").strip()
        if new_content:
            r.content = new_content
            db.session.commit()
    return redirect(url_for("reflection"))

@app.route("/dashboard")
@login_required
def dashboard():
    return render_template("dashboard.html")

@app.route("/about")
@login_required
def about():
    return render_template("about.html")

with app.app_context():
    db.create_all()

if __name__ == "__main__":
    app.run(debug=True)
