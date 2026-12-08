
from flask import Blueprint, request, jsonify
from database import db
from models import User, Branch, Stock
from argon2 import PasswordHasher
import requests

routes = Blueprint("routes", __name__, url_prefix="/api")

ph = PasswordHasher()



# ADMIN - USER OPERATIONS
# -------------------------

@routes.route("/users", methods=["GET"])
def get_users():
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/users/<int:user_id>", methods=["GET"])
def get_user(user_id):
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/users", methods=["POST"])
def create_user():
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/users/<int:user_id>", methods=["PATCH"])
def update_user(user_id):
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/users/<int:user_id>/password", methods=["PATCH"])
def change_password(user_id):
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/users/<int:user_id>", methods=["DELETE"])
def delete_user(user_id):
    return jsonify({"message": "Not implemented"}), 501


# ADMIN - BRANCH OPERATIONS
# -------------------------

@routes.route("/branches", methods=["GET"])
def get_branches():
    return jsonify({"message": "Not implemented"}), 501


# STORE MANAGER - STOCK
# -------------------------
@routes.route("/stock", methods=["GET"])
def get_stock():
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/stock/<product_id>", methods=["GET"])
def get_product_stock(product_id):
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/stock/add", methods=["POST"])
def add_stock():
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/stock/remove", methods=["POST"])
def remove_stock():
    return jsonify({"message": "Not implemented"}), 501



# EXTERNAL PRODUCT API
# -------------------------

@routes.route("/products", methods=["GET"])
def get_products():
    return jsonify({"message": "Not implemented"}), 501


@routes.route("/products/<product_id>", methods=["GET"])
def get_product(product_id):
    return jsonify({"message": "Not implemented"}), 501
