from functools import wraps
from flask import Blueprint, render_template, request, session, redirect, url_for, abort, g
from werkzeug.security import generate_password_hash, check_password_hash

auth = Blueprint("auth", __name__, url_prefix="/auth")


def hash_password(password):
    return generate_password_hash(password)


def verify_password(password_hash, password):
    return check_password_hash(password_hash, password)


@auth.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        return render_template("login.html")

    from models import User

    username = request.form.get("username", "").strip()
    password = request.form.get("password", "")

    user = User.query.filter_by(
        username=username,
        is_deleted=False
    ).first()

    if not user or not verify_password(user.password_hash, password):
        return render_template(
            "login.html",
            error="Invalid username or password"
        ), 401

    session.clear()
    session["user_id"] = user.id

    if user.role == "admin":
        return redirect("/users", code=303)

    return redirect("/stock", code=303)


@auth.post("/logout")
def logout():
    session.clear()
    return redirect(url_for("auth.login"), code=303)


def login_required(function):
    @wraps(function)
    def wrapper(*args, **kwargs):
        from models import User

        user_id = session.get("user_id")

        if user_id is None:
            return redirect(url_for("auth.login"))

        user = User.query.filter_by(
            id=user_id,
            is_deleted=False
        ).first()

        if not user:
            session.clear()
            return redirect(url_for("auth.login"))

        g.user = user

        return function(*args, **kwargs)

    return wrapper


def role_required(role):
    def decorator(function):
        @login_required
        @wraps(function)
        def wrapper(*args, **kwargs):
            if g.user.role != role:
                abort(403)

            return function(*args, **kwargs)

        return wrapper

    return decorator
