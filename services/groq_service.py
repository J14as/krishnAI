import os
from dotenv import load_dotenv
from groq import Groq
from services.krishna_prompt import KRISHNA_PROMPT

# Load environment variables
load_dotenv()

_client = None
DEFAULT_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")


def _get_client():
    global _client
    if _client is None:
        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            raise RuntimeError("GROQ_API_KEY is not set in the environment.")
        _client = Groq(api_key=api_key)
    return _client


def _build_messages(user_message, history=None):
    messages = [{"role": "system", "content": KRISHNA_PROMPT}]
    if history:
        for turn in history[-6:]:
            user_text = (turn.get("user_message") or "").strip()
            ai_text = (turn.get("ai_response") or "").strip()
            if user_text:
                messages.append({"role": "user", "content": user_text})
            if ai_text:
                messages.append({"role": "assistant", "content": ai_text})
    messages.append({"role": "user", "content": user_message})
    return messages


def get_krishna_response(user_message, history=None):
    client = _get_client()
    response = client.chat.completions.create(
        model=DEFAULT_MODEL,
        messages=_build_messages(user_message, history),
        temperature=0.7,
        max_tokens=1500,
    )
    return response.choices[0].message.content


def stream_krishna_response(user_message, history=None):
    """Yield text deltas as soon as Groq emits them."""
    client = _get_client()
    stream = client.chat.completions.create(
        model=DEFAULT_MODEL,
        messages=_build_messages(user_message, history),
        temperature=0.7,
        max_tokens=1500,
        stream=True,
    )
    for chunk in stream:
        delta = chunk.choices[0].delta.content
        if delta:
            yield delta
