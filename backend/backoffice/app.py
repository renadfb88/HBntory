import os
from flask import Flask, render_template
from flask_wtf.csrf import CSRFProtect
from auth import auth, role_required
from database import db
from flask_migrate import Migrate
import models
from routes import routes, internal_routes


app = Flask(
    __name__,
    template_folder="../../frontend/backoffice/templates",
    static_folder="../../frontend/backoffice/static",
    
)

app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///hbntory.db"
app.register_blueprint(internal_routes)

CSRFProtect(app)

app.register_blueprint(auth)
app.register_blueprint(routes)

#frontend pages blueprint
from pages import pages
app.register_blueprint(pages)

# Initialize database
db.init_app(app)

# Initialize migrations
migrate = Migrate(app, db)


@app.get("/history")
@role_required("store_manager")
def history():
    return render_template("history.html")


@app.get("/activity")
@role_required("admin")
def activity():
    return render_template("activity.html")


if __name__ == "__main__":
    app.run(port=5000)
