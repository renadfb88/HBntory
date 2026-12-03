import os
from flask import Flask
from flask_wtf.csrf import CSRFProtect
from auth import auth

app = Flask(
    __name__,
    template_folder="../../frontend/backoffice/templates",
    static_folder="../../frontend/backoffice/static"
)

app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

CSRFProtect(app)

app.register_blueprint(auth)

if __name__ == "__main__":
    app.run(port=5000)
