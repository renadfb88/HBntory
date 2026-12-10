
import os
import requests

from flask import Blueprint, request, jsonify, g
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from argon2 import PasswordHasher

from database import db
from models import User, Branch, Stock, ActivityLog, log_activity
from auth import role_required
import hmac


routes = Blueprint("routes", __name__, url_prefix="/api")
internal_routes = Blueprint(
    "internal_routes",
    __name__,
    url_prefix="/internal"
)

# chevk the authentication token for internal service communication
def verify_service_token():
    expected_token = os.getenv("INTERNAL_SERVICE_TOKEN")

    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")

    if not expected_token:
        return False

    if scheme.lower() != "bearer":
        return False

    return hmac.compare_digest(
        token.encode("utf-8"),
        expected_token.encode("utf-8")
    )

ph = PasswordHasher()

PRODUCT_API_URL = os.getenv(
    "PRODUCT_API_URL",
    "http://127.0.0.1:5001"
).rstrip("/")

LOW_STOCK_THRESHOLD = 5

# ==========================================
# INTERNAL STOCK API
# ==========================================

@internal_routes.route("/stock", methods=["GET"])
def get_internal_stock():

    if not verify_service_token():
        return error("Unauthorized service", 401)

    product_id = request.args.get("product_id")
    branch_id = request.args.get("branch_id")

    query = Stock.query.filter(Stock.quantity > 0)

    # Optional product filter
    if product_id is not None:

        if not valid_product_id(product_id):
            return error("Invalid product ID", 400)

        query = query.filter_by(
            product_id=product_id
        )

    # Optional branch filter
    if branch_id is not None:

        try:
            branch_id = int(branch_id)

            if branch_id <= 0:
                return error("Invalid branch ID", 400)

        except ValueError:
            return error("Invalid branch ID", 400)

        if not db.session.get(Branch, branch_id):
            return error("Branch not found", 404)

        query = query.filter_by(
            branch_id=branch_id
        )

    stocks = query.all()

    return jsonify([
        {
            "branch_id": stock.branch_id,
            "branch_name": stock.branch.name,
            "product_id": stock.product_id,
            "quantity": stock.quantity
        }
        for stock in stocks
    ])

# ==========================================
# HELPER FUNCTIONS
# ==========================================


def success(message, data=None, status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def error(message, status=400, data=None):
    return jsonify({
        "success": False,
        "message": message,
        "data": data
    }), status


# Commit database changes

def commit_changes():
    try:
        db.session.commit()

    except IntegrityError:
        db.session.rollback()
        return error("Database constraint violation", 409)

    except SQLAlchemyError:
        db.session.rollback()
        return error("Database operation failed", 500)

    return None


# ==========================================
# STOCK STATUS AND ALERTS
# ==========================================


def get_stock_status(quantity):

    if quantity == 0:
        return "out_of_stock"

    elif quantity <= LOW_STOCK_THRESHOLD:
        return "low_stock"

    return "in_stock"


def get_stock_alert(quantity):

    if quantity == 0:
        return {
            "type": "danger",
            "message": "Product is out of stock"
        }

    elif quantity <= LOW_STOCK_THRESHOLD:
        return {
            "type": "warning",
            "message": f"Low stock! Only {quantity} units remaining"
        }

    return None


# ==========================================
# SERIALIZATION
# ==========================================


def serialize_user(user):
    return {
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "branchID": user.branchID,
        "branch_name": user.branch.name if user.branch else None,
        "is_deleted": user.is_deleted,
        "created_at": user.created_at.isoformat(),
        "updated_at": user.updated_at.isoformat()
    }


def serialize_branch(branch):
    return {
        "id": branch.id,
        "name": branch.name,
        "location": branch.location
    }


def serialize_stock(stock):
    return {
        "id": stock.id,
        "product_id": stock.product_id,
        "branch_id": stock.branch_id,
        "quantity": stock.quantity,
        "status": get_stock_status(stock.quantity),
        "alert": get_stock_alert(stock.quantity),
        "created_at": stock.created_at.isoformat(),
        "updated_at": stock.updated_at.isoformat()
    }


# ==========================================
# PRODUCT API HELPERS
# ==========================================


def valid_product_id(product_id):

    return (
        isinstance(product_id, str)
        and 0 < len(product_id) <= 50
        and product_id.isascii()
        and all(
            char.isalnum() or char in "-_"
            for char in product_id
        )
    )


def fetch_products(path="/products", params=None):

    try:
        response = requests.get(
            f"{PRODUCT_API_URL}/api/v1{path}",
            params=params,
            timeout=5
        )

        if response.status_code == 404:
            return None, error("Product not found", 404)

        if response.status_code == 400:
            return None, error("Invalid product request", 400)

        response.raise_for_status()

    except requests.RequestException:
        return None, error("Product API unavailable", 503)

    try:
        return response.json(), None

    except ValueError:
        return None, error("Invalid Product API response", 502)


def validate_product(product_id):

    if not valid_product_id(product_id):
        return None, error("Invalid product ID", 400)

    product, failure = fetch_products(
        f"/products/{product_id}"
    )

    if failure is not None:
        return None, failure

    if not isinstance(product, dict):
        return None, error("Invalid Product API response", 502)

    sku = product.get("sku")

    if not valid_product_id(sku):
        return None, error("Invalid product SKU", 502)

    return sku, None


# Handle database errors

@routes.errorhandler(SQLAlchemyError)
def handle_database_error(exception):

    db.session.rollback()

    return error("Database operation failed", 500)


# ==========================================
# ADMIN - USER OPERATIONS
# ==========================================


# 01 - Get all active users

@routes.route("/users", methods=["GET"])
@role_required("admin")
def get_users():

    users = User.query.filter_by(
        is_deleted=False
    ).all()

    return success(
        "Users retrieved successfully",
        [serialize_user(user) for user in users]
    )


# 02 - Get a specific user

@routes.route("/users/<int:user_id>", methods=["GET"])
@role_required("admin")
def get_user(user_id):

    user = User.query.filter_by(
        id=user_id,
        is_deleted=False
    ).first()

    if not user:
        return error("User not found", 404)

    return success(
        "User retrieved successfully",
        serialize_user(user)
    )


# 03 - Create a new store manager

@routes.route("/users", methods=["POST"])
@role_required("admin")
def create_user():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return error("Invalid request body")

    username = data.get("username")
    password = data.get("password")
    branch_id = data.get("branchID")

    # Validate username

    if not isinstance(username, str):
        return error("Invalid username")

    username = username.strip()

    if not username or len(username) > 80:
        return error("Invalid username")

    # Validate password

    if not isinstance(password, str) or not password.strip():
        return error("Password is required")

    # Validate branch ID

    if type(branch_id) is not int or branch_id <= 0:
        return error("Valid branchID is required")

    # Prevent creating another admin

    if data.get("role", "store_manager") != "store_manager":
        return error("Only store managers can be created", 403)

    # Check username uniqueness

    existing_user = User.query.filter_by(
        username=username
    ).first()

    if existing_user:
        return error("Username already exists", 409)

    # Check branch existence

    branch = db.session.get(Branch, branch_id)

    if not branch:
        return error("Branch not found", 404)

    # Create the user

    user = User(
        username=username,
        password_hash=ph.hash(password),
        role="store_manager",
        branchID=branch_id,
        is_deleted=False
    )

    db.session.add(user)

    log_activity(g.user, "user.create", detail=user.username)

    failure = commit_changes()

    if failure is not None:
        return failure

    return success(
        "User created successfully",
        serialize_user(user),
        201
    )


# 04 - Update user information

@routes.route("/users/<int:user_id>/edit/", methods=["POST"])
@role_required("admin")
def update_user(user_id):

    user = User.query.filter_by(
        id=user_id,
        is_deleted=False
    ).first()

    if not user:
        return error("User not found", 404)

    # Protect the admin account

    if user.role == "admin":
        return error("Admin account cannot be modified here", 403)

    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not data:
        return error("Invalid request body")

    allowed_fields = {"username", "branchID"}

    if set(data) - allowed_fields:
        return error("Unsupported fields")

    changes = {}

    # Validate username

    if "username" in data:

        username = data["username"]

        if not isinstance(username, str):
            return error("Invalid username")

        username = username.strip()

        if not username or len(username) > 80:
            return error("Invalid username")

        existing_user = User.query.filter(
            User.username == username,
            User.id != user_id
        ).first()

        if existing_user:
            return error("Username already exists", 409)

        changes["username"] = username

    # Validate branch

    if "branchID" in data:

        branch_id = data["branchID"]

        if type(branch_id) is not int or branch_id <= 0:
            return error("Invalid branchID")

        branch = db.session.get(Branch, branch_id)

        if not branch:
            return error("Branch not found", 404)

        changes["branchID"] = branch_id

    # Apply validated changes

    for field, value in changes.items():
        setattr(user, field, value)

    log_activity(g.user, "user.update", detail=user.username)

    failure = commit_changes()

    if failure is not None:
        return failure

    return success(
        "User updated successfully",
        serialize_user(user)
    )


# 05 - Change user password

@routes.route(
    "/users/<int:user_id>/password",
    methods=["POST"]
)
@role_required("admin")
def change_password(user_id):

    user = User.query.filter_by(
        id=user_id,
        is_deleted=False
    ).first()

    if not user:
        return error("User not found", 404)

    if user.role == "admin":
        return error("Cannot reset admin password here", 403)

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return error("Invalid request body")

    password = data.get("password")

    if not isinstance(password, str) or not password.strip():
        return error("Valid password is required")

    user.password_hash = ph.hash(password)

    log_activity(g.user, "user.password", detail=user.username)

    failure = commit_changes()

    if failure is not None:
        return failure

    return success("Password updated successfully")


# 06 - Soft delete user

@routes.route("/users/<int:user_id>/delete/", methods=["POST"])
@role_required("admin")
def delete_user(user_id):

    user = User.query.filter_by(
        id=user_id,
        is_deleted=False
    ).first()

    if not user:
        return error("User not found", 404)

    if user.role == "admin":
        return error("Admin cannot be deleted", 403)

    user.is_deleted = True

    log_activity(g.user, "user.delete", detail=user.username)

    failure = commit_changes()

    if failure is not None:
        return failure

    return success("User deleted successfully")


# ==========================================
# ADMIN - BRANCH OPERATIONS
# ==========================================


# 07 - Get all branches

@routes.route("/branches", methods=["GET"])
@role_required("admin")
def get_branches():

    branches = Branch.query.all()

    return success(
        "Branches retrieved successfully",
        [serialize_branch(branch) for branch in branches]
    )


# ==========================================
# STORE MANAGER - STOCK OPERATIONS
# ==========================================


# 08 - Get current branch stock

@routes.route("/stock", methods=["GET"])
@role_required("store_manager")
def get_stock():

    branch_id = g.user.branchID

    stocks = Stock.query.filter_by(
        branch_id=branch_id
    ).all()

    return success(
        "Stock retrieved successfully",
        [serialize_stock(stock) for stock in stocks]
    )


# 09 - Get a specific product's stock

@routes.route("/stock/<product_id>", methods=["GET"])
@role_required("store_manager")
def get_product_stock(product_id):

    if not valid_product_id(product_id):
        return error("Invalid product ID")

    stock = Stock.query.filter_by(
        product_id=product_id,
        branch_id=g.user.branchID
    ).first()

    if not stock:
        return error("Stock record not found", 404)

    return success(
        "Stock retrieved successfully",
        serialize_stock(stock)
    )


# 10 - Add stock quantity

@routes.route("/stock/add", methods=["POST"])
@role_required("store_manager")
def add_stock():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return error("Invalid request body")

    product_id = data.get("product_id")
    quantity = data.get("quantity")

    # Validate quantity

    if type(quantity) is not int or quantity <= 0:
        return error("Quantity must be a positive integer")

    # Validate product using External Product API

    sku, failure = validate_product(product_id)

    if failure is not None:
        return failure

    # Get branch from authenticated user

    branch_id = g.user.branchID

    # Increase existing stock quantity

    updated = Stock.query.filter_by(
        product_id=sku,
        branch_id=branch_id
    ).update({
        Stock.quantity: Stock.quantity + quantity
    })

    # Create a stock record if it does not exist

    if updated == 0:

        stock = Stock(
            product_id=sku,
            branch_id=branch_id,
            quantity=quantity
        )

        db.session.add(stock)

    stock = Stock.query.filter_by(
        product_id=sku,
        branch_id=branch_id
    ).first()

    log_activity(
        g.user,
        "stock.add",
        branch_id=branch_id,
        product_id=sku,
        quantity=quantity,
        quantity_after=stock.quantity
    )

    failure = commit_changes()

    if failure is not None:
        return failure

    # Retrieve updated stock

    stock = Stock.query.filter_by(
        product_id=sku,
        branch_id=branch_id
    ).first()

    return success(
        "Stock added successfully",
        serialize_stock(stock),
        201 if updated == 0 else 200
    )


# 11 - Remove stock quantity

@routes.route("/stock/remove", methods=["POST"])
@role_required("store_manager")
def remove_stock():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return error("Invalid request body")

    product_id = data.get("product_id")
    quantity = data.get("quantity")

    # Validate product ID

    if not valid_product_id(product_id):
        return error("Invalid product ID")

    # Validate requested quantity

    if type(quantity) is not int or quantity <= 0:
        return error("Quantity must be a positive integer")

    # Get branch from authenticated user

    branch_id = g.user.branchID

    # Remove quantity only when enough stock exists

    updated = Stock.query.filter(
        Stock.product_id == product_id,
        Stock.branch_id == branch_id,
        Stock.quantity >= quantity
    ).update({
        Stock.quantity: Stock.quantity - quantity
    })

    # Handle rejected stock removal

    if updated == 0:

        stock = Stock.query.filter_by(
            product_id=product_id,
            branch_id=branch_id
        ).first()

        if stock is None:

            db.session.rollback()

            return error("Stock record not found", 404)

        available_quantity = stock.quantity

        db.session.rollback()

        return error(
            "Insufficient stock quantity",
            409,
            {
                "product_id": product_id,
                "available_quantity": available_quantity,
                "requested_quantity": quantity,
                "status": get_stock_status(available_quantity),
                "alert": get_stock_alert(available_quantity)
            }
        )

    stock = Stock.query.filter_by(
        product_id=product_id,
        branch_id=branch_id
    ).first()

    log_activity(
        g.user,
        "stock.remove",
        branch_id=branch_id,
        product_id=product_id,
        quantity=quantity,
        quantity_after=stock.quantity
    )

    failure = commit_changes()

    if failure is not None:
        return failure

    # Retrieve the remaining stock

    stock = Stock.query.filter_by(
        product_id=product_id,
        branch_id=branch_id
    ).first()

    # Return quantity, stock status and alert

    return success(
        "Stock removed successfully",
        serialize_stock(stock)
    )


# ==========================================
# EXTERNAL PRODUCT API
# ==========================================


# 12 - Get products and search

@routes.route("/products", methods=["GET"])
@role_required("store_manager")
def get_products():

    params = request.args.to_dict()

    products, failure = fetch_products(
        params=params
    )

    if failure is not None:
        return failure

    return success(
        "Products retrieved successfully",
        products
    )


# 13 - Get product details

@routes.route("/products/<product_id>", methods=["GET"])
@role_required("store_manager")
def get_product(product_id):

    if not valid_product_id(product_id):
        return error("Invalid product ID")

    product, failure = fetch_products(
        f"/products/{product_id}"
    )

    if failure is not None:
        return failure

    return success(
        "Product retrieved successfully",
        product
    )


@routes.get("/stock/movements")
@role_required("store_manager")
def stock_movements():
    logs = ActivityLog.query.filter(
        ActivityLog.branch_id == g.user.branchID,
        ActivityLog.action.in_(["stock.add", "stock.remove"])
    ).order_by(ActivityLog.id.desc()).all()

    return success("Stock movements retrieved", [
        {
            "id": log.id,
            "product_id": log.product_id,
            "change": log.action.split(".")[1],
            "quantity": log.quantity,
            "quantity_after": log.quantity_after,
            "username": log.username,
            "created_at": log.created_at.isoformat()
        }
        for log in logs
    ])


@routes.get("/activity")
@role_required("admin")
def activity_logs():
    logs = ActivityLog.query.order_by(ActivityLog.id.desc()).all()

    return success("Activity logs retrieved", [
        {
            "id": log.id,
            "username": log.username,
            "role": log.role,
            "action": log.action,
            "detail": log.detail,
            "created_at": log.created_at.isoformat()
        }
        for log in logs
    ])
