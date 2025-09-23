import os
from flask import Flask, render_template, jsonify, request
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import pytz # <-- Import the timezone library

# --- APP CONFIGURATION ---
app = Flask(__name__)
basedir = os.path.abspath(os.path.dirname(__file__))
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + os.path.join(basedir, 'pos.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)


# --- DATABASE MODELS ---
class MenuItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), unique=True, nullable=False)
    price = db.Column(db.Float, nullable=False)

class Bill(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    customer_name = db.Column(db.String(100), nullable=False, default='Walk-in Customer')
    total = db.Column(db.Float, nullable=False)
    payment_method = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    items = db.relationship('BillItem', backref='bill', cascade="all, delete-orphan", lazy=True)

class BillItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    price = db.Column(db.Float, nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    bill_id = db.Column(db.Integer, db.ForeignKey('bill.id'), nullable=False)


# --- API ROUTES (Only the 'get_sales' route is changed) ---
@app.route('/api/menu', methods=['GET'])
def get_menu_items():
    menu_items = MenuItem.query.order_by(MenuItem.name).all()
    return jsonify([{'id': item.id, 'name': item.name, 'price': item.price} for item in menu_items])

@app.route('/api/menu', methods=['POST'])
def add_menu_item():
    data = request.get_json()
    if not data or 'name' not in data or 'price' not in data:
        return jsonify({'status': 'error', 'message': 'Missing name or price'}), 400
    if MenuItem.query.filter_by(name=data['name']).first():
         return jsonify({'status': 'error', 'message': f"Item '{data['name']}' already exists."}), 409
    new_item = MenuItem(name=data['name'], price=data['price'])
    db.session.add(new_item)
    db.session.commit()
    return jsonify({'status': 'success', 'id': new_item.id, 'name': new_item.name, 'price': new_item.price}), 201

@app.route('/api/menu/<int:item_id>', methods=['DELETE'])
def delete_menu_item(item_id):
    item = MenuItem.query.get(item_id)
    if item:
        db.session.delete(item)
        db.session.commit()
        return jsonify({'status': 'success'}), 200
    return jsonify({'status': 'error', 'message': 'Item not found'}), 404

@app.route('/api/bills', methods=['POST'])
def create_bill():
    data = request.get_json()
    new_bill = Bill(
        customer_name=data.get('customerName', 'Walk-in Customer'),
        total=data['total'],
        payment_method=data['paymentMethod']
    )
    for item_data in data['items']:
        item = BillItem(
            name=item_data['name'],
            price=item_data['price'],
            quantity=item_data['quantity']
        )
        new_bill.items.append(item)
    db.session.add(new_bill)
    db.session.commit()
    return jsonify({"status": "success", "bill_id": new_bill.id}), 201

@app.route('/api/sales', methods=['GET'])
def get_sales():
    date_str = request.args.get('date')
    if not date_str:
        return jsonify({'status': 'error', 'message': 'Date parameter is required'}), 400
    try:
        target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({'status': 'error', 'message': 'Invalid date format. Use YYYY-MM-DD'}), 400

    bills = Bill.query.filter(db.func.date(Bill.created_at) == target_date).order_by(Bill.created_at.asc()).all()
    
    # --- TIMEZONE CORRECTION LOGIC ---
    ist_tz = pytz.timezone('Asia/Kolkata') # Define the target timezone (India Standard Time)
    utc_tz = pytz.utc
    
    sales_data = []
    for bill in bills:
        # Localize the naive datetime from DB to UTC, then convert to IST
        utc_time = utc_tz.localize(bill.created_at)
        ist_time = utc_time.astimezone(ist_tz)
        
        bill_items = [{'name': item.name, 'quantity': item.quantity} for item in bill.items]
        
        sales_data.append({
            'id': bill.id,
            'time': ist_time.strftime('%H:%M'),  # <-- Use the corrected time
            'customerName': bill.customer_name,
            'paymentMethod': bill.payment_method,
            'total': bill.total,
            'items': bill_items
        })
    return jsonify(sales_data)

# --- FRONTEND ROUTE ---
@app.route('/')
def index():
    return render_template('index.html')

# --- INITIALIZATION ---
if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    app.run(debug=True)