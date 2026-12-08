from flask import Flask, request, jsonify
from agent import answer_question

app = Flask(__name__)


@app.post("/api/ask")
def ask():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        data = {}

    question = data.get("question")

    if not isinstance(question, str) or not question.strip():
        return jsonify({
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Question must be a non-empty string."
            }
        }), 422

    try:
        answer = answer_question(question.strip())

        if not answer:
            raise RuntimeError("Empty AI response")

        return jsonify({"answer": answer}), 200

    except Exception:
        app.logger.exception("AI query failed")

        return jsonify({
            "error": {
                "code": "SERVICE_UNAVAILABLE",
                "message": "The requested service is unavailable."
            }
        }), 503


if __name__ == "__main__":
    app.run(port=8000)
