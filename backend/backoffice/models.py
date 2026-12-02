from database import db

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(128), nullable=False)
    branchID = db.Column(db.Integer, db.ForeignKey('branch.id'), nullable=False)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)
    role = db.Column(db.String(50), default='user', nullable=False)  # Add a role column to distinguish between admin and regular users
    timestamps = db.Column(db.DateTime, default=db.func.current_timestamp(), nullable=False)


class Branch(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), unique=True, nullable=False)
    # Establish a relationship with the User model حتى يتم الاستعلام عن المستخدمين بشكل اسرع 
    users = db.relationship('User', backref='branch', lazy=True)


class Stock(db.Model):
    id = db.Column(db.Integer , primary_key=True)
    product_id = db.Column(db.String(50), nullable=False)  # SKU من Product API
    branch_id = db.Column(db.Integer , db.ForeignKey('branch.id'), nullable=False)
    quantity = db.Column(db.Integer , nullable=False)

    created_at = db.Column(db.DateTime, default=db.func.current_timestamp(), nullable=False)
    updated_at = db.Column(db.DateTime, default=db.func.current_timestamp(), onupdate=db.func.current_timestamp(), nullable=False)



    __table_args__ = (
    db.UniqueConstraint('product_id', 'branch_id', name='uq_stock_product_branch'),
    db.CheckConstraint("role IN ('admin', 'user')", name='ck_user_role'),

)


    


