# KrishnAI Project Thesis Document

## 1. Project Title
**KrishnAI — Ancient Wisdom. Modern Guidance.**

## 2. Abstract
KrishnAI is a web-based student guidance system that blends AI-powered conversational support with Bhagavad Gita inspired wisdom. Designed for students facing academic stress, confusion, and low motivation, KrishnAI uses a Krishna-style chatbot to provide empathetic guidance, daily shlokas, and a personal reflection journal.

## 3. Problem Statement
Students frequently feel overwhelmed by academic pressure and lack meaningful emotional support. Existing guidance tools often provide generic or shallow advice, lacking ethical depth and emotional grounding. KrishnAI aims to create a supportive experience by merging spiritual wisdom with modern AI.

## 4. Objectives
- Provide a secure platform for students to seek guidance.
- Offer AI-generated counseling that feels compassionate and values-based.
- Present daily Bhagavad Gita shlokas with accessible explanations.
- Enable reflection tracking to help users monitor personal growth.
- Build an intuitive, responsive interface suitable for web and mobile viewports.

## 5. Scope of the System
KrishnAI includes the following core modules:
- User Authentication (Signup/Login/Logout)
- Chat Interface with Krishna-inspired AI responses
- Daily Shloka Delivery and Explanation
- Personal Reflection Journal
- Dashboard and About pages

## 6. Technical Stack
- Backend: Python, Flask
- Database: SQLite (development), PostgreSQL support via `DATABASE_URL`
- Authentication: Flask-Login
- AI Engine: Groq AI with `llama-3.1-8b-instant`
- Frontend: HTML, CSS, Flask Jinja2 templates
- Environment: `python-dotenv` for secret management

## 7. System Architecture
The application follows a classic Flask MVC-style architecture:
- `app.py` acts as the application controller and request router.
- `models/` defines the database entities.
- `services/` contains business services for AI and shloka delivery.
- `templates/` stores HTML views rendered by Flask.
- `static/` provides styling and optional assets.

### 7.1 Flask Routes
Key routes include:
- `/signup` — account creation
- `/login` — user login
- `/logout` — sign out
- `/dashboard` — user home page after login
- `/chat` — chat with Krishna-style AI
- `/daily-shloka` — daily verse page
- `/reflection` — create, edit, delete reflections
- `/about` — project information page

## 8. Data Model
The database uses SQLAlchemy and stores data in the following models:

### 8.1 User
Fields:
- `id`, `username`, `email`, `password_hash`
- Passwords are hashed using Werkzeug security utilities.

### 8.2 Conversation
Fields:
- `id`, `user_id`, `title`, `created_at`
- A conversation groups chat messages for a user.

### 8.3 Chat
Fields:
- `id`, `user_id`, `conversation_id`, `user_message`, `ai_response`
- Stores each message pair exchanged with the AI in a specific conversation.

### 8.4 Reflection
Fields:
- `id`, `user_id`, `content`
- Captures the user’s self-reflection entries.

## 9. AI Integration
The AI chatbot is implemented in `services/groq_service.py`.
- A Krishna-style prompt is defined in `services/krishna_prompt.py`.
- The app calls `get_krishna_response(user_message)` to query Groq AI.
- The prompt directs the AI to respond as Lord Krishna with empathy and references to Bhagavad Gita verses.

## 10. Daily Shloka Service
`services/shloka_service.py` contains a set of curated shlokas, meanings, explanations, and examples.
- `get_daily_shloka()` selects one verse randomly.
- Each shloka includes contextual explanation and real-life examples.

## 11. Functional Workflow
### 11.1 Signup/Login
1. User signs up with a username, email, and password.
2. Password is hashed and stored securely.
3. User logs in and Flask-Login manages session state.

### 11.2 Chat
1. User visits `/chat`.
2. The app retrieves or creates a conversation.
3. User submits a query via POST.
4. The backend calls Groq AI and stores both the question and AI response.
5. The chat history displays the conversation.

### 11.3 Daily Shloka
1. User visits `/daily-shloka`.
2. The app retrieves one verse from `SHLOKAS`.
3. The template renders the verse, meaning, and explanation.

### 11.4 Reflection
1. User enters personal reflections.
2. Reflection is stored in the database.
3. Users can edit or delete reflections via protected routes.

## 12. Security Considerations
- Sensitive configuration values such as `GROQ_API_KEY` and `SECRET_KEY` are expected to be stored in environment variables via `.env`.
- Passwords are never stored in plain text.
- Protected routes use `@login_required` to restrict access to authenticated users.
- The app supports production-ready database URLs.

## 13. Project Strengths
- Real-world guidance focus tailored for student emotional well-being.
- Integration of spiritual wisdom with modern conversational AI.
- Clear separation of concerns between app routing, models, AI service, and UI.
- Simple deployment path with SQLite for local use and PostgreSQL compatibility for production.

## 14. Limitations and Challenges
- No explicit user role management beyond simple authenticated users.
- AI responses depend on external Groq API availability.
- Validation and error handling can be enhanced for production readiness.
- No file upload or multimedia support at this stage.

## 15. Future Enhancements
- Add mood tracking and analytics dashboard.
- Introduce personalized chat prompts based on user emotional state.
- Add multi-language support for wider accessibility.
- Add unit tests and automated deployment scripts.
- Enhance the dashboard with summary statistics and progress charts.

## 16. Installation and Run Instructions
1. Clone the repository.
2. Create and activate a Python virtual environment.

```powershell
python -m venv venv
venv\Scripts\Activate
```

3. Install required packages:

```powershell
pip install -r requirements.txt
```

4. Create a `.env` file with:

```text
GROQ_API_KEY=your_groq_api_key_here
SECRET_KEY=your_flask_secret_key
DATABASE_URL=sqlite:///database.db
```

5. Run the application:

```powershell
python app.py
```

6. Open the browser at `http://127.0.0.1:5000`.

## 17. Conclusion
KrishnAI is a meaningful student support platform that combines AI-driven conversational guidance with spiritual wisdom. It provides a secure environment for students to engage with a Krishna-inspired mentor, reflect on their personal growth, and receive daily motivational teachings.

---

*Prepared for project documentation and external presentation.*
