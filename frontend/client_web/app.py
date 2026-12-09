"""HBntory Client Web: public pages for anonymous customers (port 3000).

Run from the repo root:   .venv\\Scripts\\python frontend/client_web/app.py

Pages: /  /ask  /branches  /about
API:   POST /api/ask  -> forwards the question to the AI Query Service (backend/ai_service, port 8000)
       and turns its plain {"answer": "..."} into the richer JSON the chat page uses
       (status, answer, products, suggestions, sources). See docs/api-ask-contract.md and docs/FRONTEND.md.
The browser never calls port 8000 directly (no CORS needed, and the AI URL stays private).
"""
import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path

from flask import Flask, jsonify, render_template, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent

# Shared design system (tokens.css, base.css, components.css, theme.js): frontend/design-system
DS_DIR = Path(os.environ.get("DS_DIR", BASE_DIR.parent / "design-system")).resolve()

app = Flask(__name__)
app.config["BACKOFFICE_URL"] = os.environ.get("BACKOFFICE_URL", "http://127.0.0.1:5000").rstrip("/")
# AI Query Service endpoint (docs/api_contract.md section 6)
app.config["AI_SERVICE_URL"] = os.environ.get("AI_SERVICE_URL", "http://127.0.0.1:8000/api/ask").strip()
# The agent can call the local LLM several times per question, so give it time.
app.config["AI_TIMEOUT"] = float(os.environ.get("AI_TIMEOUT", "150"))

MAX_QUESTION_LENGTH = 300


def load_branches():
    """Branch list for /branches and /about (data/branches.json). There is no public branch API yet."""
    with open(BASE_DIR / "data" / "branches.json", encoding="utf-8") as f:
        return json.load(f)["branches"]


@app.context_processor
def inject_globals():
    return {
        "backoffice_url": app.config["BACKOFFICE_URL"],
        "nav_items": [("ask", "Assistant"), ("branches", "Our branches"), ("about", "About us")],
    }


@app.route("/ds/<path:filename>")
def ds(filename):
    """Serve the shared design-system files."""
    return send_from_directory(DS_DIR, filename)


# ---------- Pages ----------

@app.route("/")
def landing():
    return render_template("landing.html")


@app.route("/ask")
def ask():
    return render_template("ask.html", branches=load_branches())


@app.route("/branches")
def branches():
    return render_template("branches.html", branches=load_branches())


@app.route("/about")
def about():
    return render_template("about.html", branch_count=len(load_branches()))


# ---------- /api/ask: browser -> Client Web -> AI Query Service ----------

# The AI service answers in free text only. These phrases mean "nothing matched", so the bot shows
# its red "not found" face. BACKEND: if the AI service ever returns a status field, use that instead.
NOT_FOUND_PHRASES = (
    "couldn't find", "could not find", "can't find", "cannot find", "unable to find",
    "not found", "no matching", "no products found", "no product found", "doesn't exist", "does not exist",
    "لم أجد", "لم يتم العثور", "لا يوجد",
)

GENERIC_SUGGESTIONS = [
    "What products are available at Malqa District?",
    "What products are available at Olaya District?",
]


def clean_answer(text):
    """Model output -> plain text for the chat bubble (it is shown as text, never as HTML)."""
    text = text.replace("\r\n", "\n").strip()
    text = re.sub(r"\*\*(.+?)\*\*|__(.+?)__", lambda m: m.group(1) or m.group(2), text)   # **bold**
    text = re.sub(r"(?m)^#{1,6}\s*", "", text)                                            # # headings
    text = re.sub(r"(?m)^\s*[-*]\s+", "• ", text)                                         # - bullets
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text


def reply(status, answer, http=200, suggestions=None):
    return jsonify({"status": status, "answer": answer, "products": [],
                    "suggestions": suggestions or [], "sources": []}), http


@app.post("/api/ask")
def api_ask():
    data = request.get_json(silent=True) or {}
    question = str(data.get("question", "")).strip()
    if not question:
        return reply("error", "Please type a question.", 400)
    question = question[:MAX_QUESTION_LENGTH]

    payload = json.dumps({"question": question}).encode("utf-8")
    req = urllib.request.Request(app.config["AI_SERVICE_URL"], data=payload, method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=app.config["AI_TIMEOUT"]) as resp:
            body = json.load(resp)
    except urllib.error.HTTPError as e:
        if e.code == 422:   # VALIDATION_ERROR from the AI service
            return reply("error", "Please type a question about a product or a branch.", 400)
        return reply("unavailable", "I'm offline right now. Please try again in a minute.", 503)
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return reply("unavailable", "I'm offline right now. Please try again in a minute.", 503)

    answer = clean_answer(str(body.get("answer") or "")) if isinstance(body, dict) else ""
    if not answer:
        return reply("unavailable", "I'm offline right now. Please try again in a minute.", 503)

    lowered = answer.lower()
    if any(p in lowered for p in NOT_FOUND_PHRASES):
        return reply("not_found", answer, 200, GENERIC_SUGGESTIONS)
    return reply("answered", answer)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 3000)),
            debug=os.environ.get("FLASK_DEBUG") == "1")
