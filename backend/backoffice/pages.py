"""Backoffice HTML page routes (blueprint "pages").

PUT THIS FILE IN:  backend/backoffice/pages.py
THEN ADD TO app.py (after the other register_blueprint lines):
    from pages import pages
    app.register_blueprint(pages)

What it does:
- Each route only RENDERS a template from frontend/backoffice/templates. It reads nothing from the
  database and changes nothing. The data on each page is loaded in the browser by
  frontend/backoffice/static/js/backoffice.js from the JSON API in routes.py (/api/...), and forms
  post JSON to that API with the CSRF token in the X-CSRFToken header. All rules stay in routes.py.
- Access uses the same decorators as the API (auth.py): an admin can't open store-manager pages and
  a store manager can't open admin pages (403).
- /ds/<file> serves the shared design system (frontend/system_design) that every page loads.
- Browser errors (403, 404 ...) show error.html. /api and /internal errors are left exactly as before.
"""
from pathlib import Path

from flask import Blueprint, g, redirect, render_template, request, send_from_directory, session, url_for
from werkzeug.exceptions import HTTPException

from auth import login_required, role_required

pages = Blueprint("pages", __name__)

# backend/backoffice/pages.py -> up two folders = repo root -> frontend/system_design
DS_DIR = Path(__file__).resolve().parents[2] / "frontend" / "design-system"


# ---------- Shared design system (tokens.css, base.css, components.css, theme.js) ----------

@pages.route("/ds/<path:filename>")
def ds(filename):
    return send_from_directory(DS_DIR, filename)


# ---------- Start page ----------

@pages.route("/")
def home():
    """Signed out -> sign-in page. Signed in -> that role's start page."""
    if session.get("user_id") is None:
        return redirect(url_for("auth.login"))
    return redirect(url_for("pages.start"))


@pages.route("/start")
@login_required
def start():
    if g.user.role == "admin":
        return redirect(url_for("pages.overview"))
    return redirect(url_for("pages.dashboard"))


# ---------- Admin ----------

@pages.route("/overview")
@role_required("admin")
def overview():
    return render_template("overview.html")


@pages.route("/users")
@role_required("admin")
def users():
    return render_template("users.html")


@pages.route("/users/new")
@role_required("admin")
def user_new():
    return render_template("user_form.html", user_id=None)


@pages.route("/users/<int:user_id>")
@role_required("admin")
def user_edit(user_id):
    return render_template("user_form.html", user_id=user_id)


@pages.route("/branches")
@role_required("admin")
def branches():
    return render_template("branches.html")


@pages.route("/activity")
@role_required("admin")
def activity():
    return render_template("activity.html")


# ---------- Store manager ----------

@pages.route("/dashboard")
@role_required("store_manager")
def dashboard():
    return render_template("dashboard.html")


@pages.route("/stock")
@role_required("store_manager")
def stock():
    return render_template("stock.html")


@pages.route("/stock/update")
@role_required("store_manager")
def stock_update():
    return render_template("stock_form.html")


@pages.route("/stock/<product_id>")
@role_required("store_manager")
def stock_product(product_id):
    return render_template("stock_product.html", product_id=product_id)


@pages.route("/history")
@role_required("store_manager")
def history():
    return render_template("history.html")


@pages.route("/alerts")
@role_required("store_manager")
def alerts():
    return render_template("alerts.html")


# ---------- Error page for browsers ----------

@pages.app_errorhandler(HTTPException)
def http_error(e):
    if request.path.startswith(("/api/", "/internal/")):
        return e   # API errors unchanged
    return render_template("error.html", code=e.code, title=e.name, message=e.description), e.code