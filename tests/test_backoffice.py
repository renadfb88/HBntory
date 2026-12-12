import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from flask import Flask

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend/backoffice"))

from database import db
from models import User, Branch, Stock
from auth import auth, hash_password
from routes import routes


class TestBackoffice(unittest.TestCase):

    def setUp(self):
        app = Flask(
            __name__,
            template_folder=str(ROOT / "frontend/backoffice/templates")
        )

        app.config.update(
            TESTING=True,
            SECRET_KEY="test-key",
            SQLALCHEMY_DATABASE_URI="sqlite:///:memory:",
            WTF_CSRF_ENABLED=False
        )

        db.init_app(app)
        app.register_blueprint(auth)
        app.register_blueprint(routes)

        self.context = app.app_context()
        self.context.push()
        self.client = app.test_client()

        db.create_all()

        password = hash_password("test123")

        db.session.add_all([
            Branch(id=1, name="Malqa"),
            Branch(id=2, name="Olaya")
        ])
        db.session.commit()

        db.session.add_all([
            User(id=1, username="admin",
                 password_hash=password, role="admin"),
            User(id=2, username="manager",
                 password_hash=password,
                 role="store_manager", branchID=1),
            Stock(product_id="HB-LAP-1001",
                  branch_id=1, quantity=10),
            Stock(product_id="HB-LAP-1001",
                  branch_id=2, quantity=10)
        ])
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.context.pop()

    def login(self, user_id):
        with self.client.session_transaction() as session:
            session["user_id"] = user_id

    def quantity(self, branch_id):
        return Stock.query.filter_by(
            product_id="HB-LAP-1001",
            branch_id=branch_id
        ).first().quantity

    # TC-01
    @patch("routes.validate_product",
           return_value=("HB-LAP-1001", None))
    def test_01_add_stock(self, mock_product):
        self.login(2)
        response = self.client.post("/api/stock/add", json={
            "product_id": "HB-LAP-1001",
            "quantity": 5
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.quantity(1), 15)

    # TC-02
    def test_02_remove_stock(self):
        self.login(2)
        response = self.client.post("/api/stock/remove", json={
            "product_id": "HB-LAP-1001",
            "quantity": 3
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.quantity(1), 7)

    # TC-03
    def test_03_insufficient_stock(self):
        self.login(2)
        response = self.client.post("/api/stock/remove", json={
            "product_id": "HB-LAP-1001",
            "quantity": 20
        })
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.quantity(1), 10)

    # TC-04
    def test_04_cross_branch(self):
        self.login(2)
        response = self.client.post("/api/stock/remove", json={
            "product_id": "HB-LAP-1001",
            "quantity": 2,
            "branch_id": 2
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.quantity(1), 8)
        self.assertEqual(self.quantity(2), 10)

    # TC-05
    def test_05_create_user(self):
        self.login(1)
        response = self.client.post("/api/users", json={
            "username": "new_manager",
            "password": "test123",
            "branchID": 1
        })
        self.assertEqual(response.status_code, 201)
        user = User.query.filter_by(
            username="new_manager"
        ).first()
        self.assertIsNotNone(user)
        self.assertEqual(user.role, "store_manager")
        self.assertEqual(user.branchID, 1)

    # TC-06
    def test_06_soft_delete_user(self):
        self.login(1)
        response = self.client.post("/api/users/2/delete/")
        self.assertEqual(response.status_code, 200)
        user = db.session.get(User, 2)
        self.assertTrue(user.is_deleted)

    # TC-07
    def test_07_deleted_user_login(self):
        user = db.session.get(User, 2)
        user.is_deleted = True
        db.session.commit()

        with patch("auth.render_template", return_value="Login"):
            response = self.client.post("/auth/login", data={
                "username": "manager",
                "password": "test123"
            })

        self.assertEqual(response.status_code, 401)

        with self.client.session_transaction() as session:
            self.assertNotIn("user_id", session)

    # TC-08
    def test_08_admin_cannot_manage_stock(self):
        self.login(1)

        for endpoint in ["add", "remove"]:
            response = self.client.post(
                f"/api/stock/{endpoint}",
                json={
                    "product_id": "HB-LAP-1001",
                    "quantity": 2
                }
            )
            self.assertEqual(response.status_code, 403)

        self.assertEqual(self.quantity(1), 10)


if __name__ == "__main__":
    unittest.main(verbosity=2)
