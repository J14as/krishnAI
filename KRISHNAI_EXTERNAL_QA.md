# KrishnAI External Evaluation Q&A

This document is prepared to help you answer external evaluation questions about the KrishnAI project.

---

## 1. Project Idea

**Q: What problem does KrishnAI solve?**
A: KrishnAI addresses student academic stress, confusion, and low motivation by providing an AI-powered guidance platform grounded in Bhagavad Gita wisdom.

**Q: Why did you choose Krishna/Gita-based guidance?**
A: The Bhagavad Gita offers timeless teachings on duty, detachment, mental balance, and courage. Krishna/Gita-based guidance makes the chatbot feel empathetic, values-driven, and culturally meaningful for students.

**Q: Who is the target user?**
A: The target users are students who need emotional support, academic motivation, and reflective guidance during their learning journey.

---

## 2. Functionality

**Q: What are the main features?**
A:
- Signup/Login authentication
- Krishna-inspired AI chat
- Daily shloka with meaning and explanation
- Personal reflection journal
- Dashboard and information page

**Q: How does the chat module work?**
A: The chat route is implemented in `app.py` at `/chat`. When a user submits a message, the app calls `get_krishna_response()` in `services/groq_service.py`, saves both user and AI messages in the database, and renders the updated chat history.

**Q: How is the daily shloka generated?**
A: The daily shloka is obtained from `services/shloka_service.py` using `get_daily_shloka()`. It randomly selects a shloka entry from a predefined list containing verse text, meaning, explanation, and example.

**Q: How does the reflection journal work?**
A: Reflections are handled in `app.py` at `/reflection`. Users can create entries via POST, and entries are stored in the `Reflection` model. They can also edit and delete reflections using protected routes.

---

## 3. Architecture

**Q: What is the application structure?**
A: The project uses a Flask MVC-like structure:
- `app.py` for routes and application setup
- `models/` for data models
- `services/` for AI and shloka services
- `templates/` for HTML views
- `static/` for CSS and assets

**Q: Why Flask?**
A: Flask is lightweight, easy to use, and well-suited for rapid web app development. It allows quick routing, template rendering, and integration with SQLAlchemy.

**Q: How do routes, templates, models, and services connect?**
A: Routes in `app.py` process requests, query or update models, call service functions, and render templates with data. Templates display data, while services encapsulate AI and shloka logic.

---

## 4. AI

**Q: Which AI service do you use?**
A: KrishnAI uses Groq AI via the `groq` Python client, calling the `llama-3.1-8b-instant` chat model.

**Q: How do you make the chatbot respond like Krishna?**
A: The chatbot uses a custom system prompt in `services/krishna_prompt.py`. It instructs the model to speak as Lord Krishna, use empathetic tone, reference Bhagavad Gita verses, and provide modern, clear guidance.

**Q: What is in `krishna_prompt.py`?**
A: It contains the `KRISHNA_PROMPT` string that defines voice, tone, response style, and situational Gita references for the AI.

**Q: How do you handle wrong or inappropriate AI responses?**
A: Currently, the app relies on prompt design and Groq AI filtering. Future work includes adding moderation checks, fallback messages, or admin review for inappropriate outputs.

---

## 5. Database and Security

**Q: What data do you store and where?**
A: Data is stored in SQLite locally (`database.db`) or PostgreSQL if `DATABASE_URL` exists. Stored data includes users, conversations, chat messages, and reflections.

**Q: How is user authentication implemented?**
A: Authentication uses Flask-Login in `app.py`. The `User` model implements `UserMixin`, and login state is managed using `login_user()`, `logout_user()`, and `@login_required`.

**Q: How do you protect passwords?**
A: Passwords are hashed using Werkzeug’s `generate_password_hash()` and checked with `check_password_hash()` in `models/user.py`.

**Q: How do you secure API keys and secrets?**
A: Secret values are loaded from environment variables using `python-dotenv` in `app.py` and `services/groq_service.py`. The `SECRET_KEY`, `GROQ_API_KEY`, and optional `DATABASE_URL` are configured externally.

---

## 6. Implementation Details

**Q: What are the key database models?**
A: Models are defined in `models/`:
- `User` stores account credentials
- `Conversation` groups chat sessions
- `Chat` stores user-AI exchanges
- `Reflection` stores journal entries

**Q: How do you support multiple conversations?**
A: Each user can have multiple `Conversation` records. `chat()` fetches conversations for the user and allows selection of a specific conversation by `conv_id`.

**Q: How do you create/edit/delete reflections?**
A: Reflections are created with POST at `/reflection`; edited with POST at `/reflection/edit/<reflection_id>`; deleted with POST at `/reflection/delete/<reflection_id>`.

**Q: What happens when a user logs in?**
A: The `/login` route validates credentials against the database, then calls `login_user(user)` and redirects to `/dashboard` on success.

---

## 7. Testing and Deployment

**Q: How can someone run this project locally?**
A: Install dependencies from `requirements.txt`, set up a `.env`, and run `python app.py`. Open `http://127.0.0.1:5000` in a browser.

**Q: What dependencies are required?**
A: The app uses Flask, Flask-Login, Flask-SQLAlchemy, python-dotenv, Werkzeug, and Groq client. Check `requirements.txt` for exact versions.

**Q: Can it run on a production server?**
A: Yes. The app supports `DATABASE_URL` for production databases and uses environment-based configuration. A production deployment should use a WSGI server like Gunicorn and stronger secret management.

**Q: How would you deploy to a cloud service?**
A: Deploy to a platform that supports Python/Flask, set environment variables `GROQ_API_KEY`, `SECRET_KEY`, and `DATABASE_URL`. Use PostgreSQL or managed database in production.

---

## 8. Strengths and Limitations

**Q: What are the strengths of your system?**
A:
- Unique combination of chat AI and spiritual guidance
- Secure login workflow
- Daily wisdom and reflection tracking
- Clear code separation and modular design

**Q: What are the main limitations today?**
A:
- No input validation or error messages for failed form submissions
- AI output is not moderated or audited in real time
- The shloka list is static and random, not truly daily
- No unit tests or automated validation

**Q: How can this project be improved?**
A:
- Add validation, form feedback, and error handling
- Add moderation or sanitization of AI responses
- Create a real daily shloka scheduler
- Add analytics, progress reports, and mood tracking

---

## 9. Future Work

**Q: What features would you add next?**
A:
- Mood-based personalization for chat responses
- Analytics dashboard for user wellbeing
- Multi-language support
- Mobile-friendly UI improvements or a native app
- Admin panel for managing shlokas and prompts

**Q: How can you make the AI more personalized?**
A: By storing user preferences, mood tags, and past conversation context, then adjusting prompt instructions and response style based on those values.

**Q: Can this system support other languages or mobile apps?**
A: Yes. The backend is language-agnostic and can serve translated templates or API endpoints. A mobile app can use the same backend APIs and authentication flow.

---

## 10. Project Relevance

**Q: Why is this project useful for students?**
A: It provides a safe, reflective support system for students who need guidance beyond generic advice, especially under academic pressure.

**Q: How does it differ from regular chatbot apps?**
A: KrishnAI blends AI with classical wisdom, offering values-based emotional support rather than purely transactional answers.

**Q: What social or educational value does it add?**
A: It encourages mindful learning, self-reflection, and resilience while connecting modern technology with cultural philosophy.

---

### Notes for Presentation
- Mention the architecture clearly: `app.py`, `models/`, `services/`, `templates/`.
- Show the custom Krishna prompt in `services/krishna_prompt.py`.
- Highlight secure authentication and environment-based configuration.
- Be honest: note that AI output is prompt-driven and the system can be enhanced with moderation.
