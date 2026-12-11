from itertools import product
from app import app
from database import db
from models import User
from models import Branch
from models import Stock
from argon2 import PasswordHasher
# this to hide the password when typing it in the terminal
from getpass import getpass 
import os
import requests



ph = PasswordHasher()

def create_admin():
    admin = User.query.filter_by(username="admin").first()
    if admin:
         print("Admin already exists")
         return
    password = getpass("Enter admin password: ")
    if not password:
        raise ValueError("Password cannot be empty")
    hashed_password = ph.hash(password)

    # Create admin using User model
    admin = User(
        username="admin",
        password_hash=hashed_password,
        role="admin",
        branchID=None,
        is_deleted=False
    )
    db.session.add(admin)
  

def create_branches():
    branches = [
        {"name": "Malqa District", "location": "Riyadh"},
        {"name": "Olaya District", "location": "Riyadh"}
    ]

    for data in branches:
        branch = Branch.query.filter_by(
            name=data["name"]
        ).first()

        if not branch:
            db.session.add(Branch(**data))

        elif branch.location is None:
            branch.location = data["location"]



def get_products():
    response = requests.get(
        os.getenv("PRODUCT_API_URL", "http://localhost:5001").rstrip("/") + "/api/v1/products",
        timeout=5
    )
    response.raise_for_status()

    return response.json()["results"]
    response.raise_for_status()

    return response.json()["results"]

def create_stock():
    products = get_products()
    branches = Branch.query.all()

    if not products:
        raise ValueError("No products available")

    if not branches:
        raise ValueError("No branches available")

    for branch in branches:
        for product in products:

            product_id = product["sku"]

            stock = Stock.query.filter_by(
                product_id=product_id,
                branch_id=branch.id
            ).first()

            if stock:
                continue

            stock = Stock(
                product_id=product_id,
                branch_id=branch.id,
                quantity=10
            )

            db.session.add(stock)
   


if __name__ == "__main__":
    with app.app_context():
        try:
            create_admin()
            create_branches()

            db.session.flush()

            create_stock()
            db.session.commit()

            print("Seed completed successfully")

        except Exception as e:
            db.session.rollback()
            print(f"Seed failed: {e}")