from database import db

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    # The nulllabel it true so can make sure the admin can't be under any branch
    branchID = db.Column(db.Integer, db.ForeignKey('branch.id'), nullable=True)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)
    role = db.Column(db.String(50), default='store_manager', nullable=False)  # Add a role column to distinguish between admin and regular users
    created_at = db.Column(db.DateTime, default=db.func.current_timestamp(), nullable=False)
    updated_at = db.Column(db.DateTime, default=db.func.current_timestamp(), onupdate=db.func.current_timestamp(), nullable=False)


    __table_args__ = (
    # Only admin and user roles are allowed in BO
    db.CheckConstraint(
        "role IN ('admin', 'store_manager')",
        name='ck_user_role'
    ),

    # Admin must not belong to a branch
    # Regular user must belong to a branch
          db.CheckConstraint(
            "(role = 'admin' AND \"branchID\" IS NULL) OR "
            "(role = 'store_manager' AND \"branchID\" IS NOT NULL)",
            name='ck_user_branch'
        ),

        # Ensure only one admin with username 'admin'
        db.CheckConstraint(
            "(role = 'admin' AND username = 'admin') OR "
            "(role = 'store_manager' AND username != 'admin')",
            name='ck_admin_username'
        ),
    )

class Branch(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), unique=True, nullable=False)
    location = db.Column(db.String(255), nullable=True)  # Optional location field
    # Establish a relationship with the User model عشان يتم الاستعلام عن المستخدمين بشكل اسرع 
    users = db.relationship('User', backref='branch', lazy=True)
    created_at = db.Column(db.DateTime, default=db.func.current_timestamp(), nullable=False)
    updated_at = db.Column(db.DateTime, default=db.func.current_timestamp(), onupdate=db.func.current_timestamp(), nullable=False)

    stocks = db.relationship(
    'Stock',
    backref='branch',
    lazy=True
)


class Stock(db.Model):
    id = db.Column(db.Integer , primary_key=True)
    product_id = db.Column(db.String(50), nullable=False)  # SKU من Product API
    branch_id = db.Column(db.Integer , db.ForeignKey('branch.id'), nullable=False)
    quantity = db.Column(db.Integer , nullable=False)

    created_at = db.Column(db.DateTime, default=db.func.current_timestamp(), nullable=False)
    updated_at = db.Column(db.DateTime, default=db.func.current_timestamp(), onupdate=db.func.current_timestamp(), nullable=False)



    __table_args__ = (
    # Ensure that each product can only have one stock entry per branch
    db.UniqueConstraint('product_id', 'branch_id', name='uq_stock_product_branch'),
   

    # make sure the quantity is not -
     db.CheckConstraint(
            'quantity >= 0',
            name='ck_stock_quantity'
        ),
)


    




class ActivityLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), nullable=True)
    role = db.Column(db.String(50), nullable=True)
    action = db.Column(db.String(50), nullable=False)
    detail = db.Column(db.String(255), nullable=True)
    branch_id = db.Column(db.Integer, db.ForeignKey('branch.id'), nullable=True)
    product_id = db.Column(db.String(50), nullable=True)
    quantity = db.Column(db.Integer, nullable=True)
    quantity_after = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, default=db.func.current_timestamp(), nullable=False)


def log_activity(user, action, detail=None, **kwargs):
    db.session.add(ActivityLog(
        username=user.username,
        role=user.role,
        action=action,
        detail=detail,
        **kwargs
    ))
