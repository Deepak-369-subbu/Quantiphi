from flask import Flask, jsonify, request, send_from_directory
import os
import re
import uuid
from datetime import datetime, timedelta

app = Flask(__name__, static_folder='public')

# In-memory store for transactions
transactions_db = []

def generate_id():
    return f"tx_{uuid.uuid4().hex[:8]}"

def parse_upi_message(raw_text):
    text = raw_text.lower().strip()
    
    # 1. Extract Amount
    amount_match = re.search(r'(?:rs\.?|inr|rupees|₹)\s*([\d,]+(?:\.\d{2})?)', text)
    amount = 0.0
    if amount_match:
        amount_str = amount_match.group(1).replace(',', '')
        try:
            amount = float(amount_str)
        except ValueError:
            pass
    else:
        numbers = re.findall(r'\b\d+(?:\.\d{2})?\b', text)
        if numbers:
            try:
                amount = float(numbers[0])
            except ValueError:
                pass
            
    # 2. Determine Transaction Type
    inbound_keywords = ['received', 'credited', 'got', 'deposited', 'refund', 'inbound', 'incoming']
    is_inbound = any(keyword in text for keyword in inbound_keywords)
    tx_type = 'inbound' if is_inbound else 'outbound'
    
    # 3. Extract Counterparty
    counterparty = "Unknown Counterparty"
    to_match = re.search(r'\b(?:to|at|on)\s+([^,.(]+)', raw_text, re.IGNORECASE)
    from_match = re.search(r'\b(?:from|by)\s+([^,.(]+)', raw_text, re.IGNORECASE)
    
    if is_inbound and from_match:
        counterparty = from_match.group(1).strip()
    elif not is_inbound and to_match:
        counterparty = to_match.group(1).strip()
    else:
        clean_text = re.sub(r'(?:rs\.?|inr|rupees|₹)\s*[\d,]+(?:\.\d{2})?', '', raw_text, flags=re.IGNORECASE)
        clean_text = re.sub(r'\b(?:paid|sent|spent|received|credited|debited|transferred|to|from|at|on|for|on|upi)\b', '', clean_text, flags=re.IGNORECASE)
        clean_text = re.sub(r'\s+', ' ', clean_text).strip()
        if clean_text:
            counterparty = clean_text
            
    counterparty = counterparty[:40]
    
    # 4. Multi-tagging Categorization (Multiple keywords can match)
    categories = []
    
    food_keywords = ['zomato', 'swiggy', 'starbucks', 'dominos', 'mcdonalds', 'kfc', 'pizza', 'restaurant', 'food', 'dining', 'cafe', 'eat', 'dinner', 'lunch']
    travel_keywords = ['uber', 'ola', 'rapido', 'bus', 'train', 'flight', 'metro', 'travel', 'cab', 'irctc', 'rail', 'ticket', 'indigo', 'airport']
    salary_keywords = ['salary', 'payroll', 'stipend', 'employer', 'company', 'bonus', 'salary credited']
    
    merchant_lower = counterparty.lower()
    full_text_lower = raw_text.lower()
    
    if any(k in merchant_lower or k in full_text_lower for k in food_keywords):
        categories.append("Food & Dining")
    if any(k in merchant_lower or k in full_text_lower for k in travel_keywords):
        categories.append("Travel & Commute")
    if any(k in merchant_lower or k in full_text_lower for k in salary_keywords) or (is_inbound and "salary" in full_text_lower):
        categories.append("Salary & Income")
        
    # 4.5 VPA Domain Parser
    vpa_match = re.search(r'\b[a-zA-Z0-9.\-_]+@[a-zA-Z0-9.\-_]+\b', raw_text)
    vpa = vpa_match.group(0) if vpa_match else None
    vpa_signature_type = None
    
    if vpa:
        vpa_lower = vpa.lower()
        if "oxigen" in vpa_lower or "netc" in vpa_lower:
            vpa_signature_type = "Travel & Commute"
            if "Travel & Commute" not in categories:
                categories.append("Travel & Commute")
                if "Miscellaneous" in categories:
                    categories.remove("Miscellaneous")
        
    if not categories:
        categories.append("Miscellaneous")
    
    # 5. Vibe Check (Expected Savings Row)
    reward_partners = ['zomato', 'swiggy', 'uber', 'amazon', 'flipkart', 'starbucks', 'netflix', 'spotify', 'myntra']
    has_cashback_keyword = 'cashback' in full_text_lower
    has_reward_partner = any(partner in full_text_lower or partner in merchant_lower for partner in reward_partners)
    
    expected_savings = None
    if tx_type == 'outbound' and (has_cashback_keyword or has_reward_partner):
        cash_value = round(amount * 0.05, 2)
        # Point-multiplier tier system
        if amount < 500:
            multiplier = "1x Base Savings"
            points = int(amount * 1)
        elif amount < 1000:
            multiplier = "2x Booster"
            points = int(amount * 2)
        else:
            multiplier = "3x Value Booster Unlocked!"
            points = int(amount * 3)
            
        expected_savings = {
            "points": points,
            "cashValue": cash_value,
            "partner": counterparty if has_reward_partner else "Cashback Program",
            "multiplier": multiplier
        }
        
    # 6. Keyword Late-Night Craving Impulse Tagging
    is_impulse = False
    late_night_keywords = ["midnight", "11pm", "12am", "1am", "2am", "3am", "4am", "late night", "cravings"]
    if "Food & Dining" in categories:
        if any(k in merchant_lower or k in full_text_lower for k in food_keywords):
            if any(k in full_text_lower for k in late_night_keywords):
                is_impulse = True
                
    # 7. Peer-to-Peer vs Merchant Classifier
    corporate_keywords = ['zomato', 'swiggy', 'uber', 'amazon', 'flipkart', 'starbucks', 'netflix', 'spotify', 'myntra', 'travelapp', 'fasttag', 'alphacorp', 'corp']
    is_corporate = any(kw in counterparty.lower() or kw in merchant_lower or kw in full_text_lower for kw in corporate_keywords)
    
    tx_class = "Commercial"
    if not is_corporate:
        tx_class = "Peer"
        
    amt_str = f"{int(amount):,}" if amount.is_integer() else f"{amount:,.2f}"
    description_text = f"Received Rs. {amt_str} from {counterparty}" if is_inbound else f"Paid Rs. {amt_str} to {counterparty}"
    
    return {
        "rawText": raw_text,
        "description": description_text,
        "counterparty": counterparty,
        "amount": amount,
        "type": tx_type,
        "categories": categories,
        "category": categories[0],  # Legacy single-tag support
        "timestamp": datetime.utcnow().isoformat() + 'Z',
        "expectedSavings": expected_savings,
        "isImpulse": is_impulse,
        "vpaSignature": vpa,
        "vpaSignatureType": vpa_signature_type,
        "transactionType": tx_class
    }

def evaluate_impulse_tx(tx):
    # Check if category matches Food & Dining AND hour is late night (11pm - 4am)
    categories = tx.get("categories", [])
    if "Food & Dining" in categories:
        # Also check Swiggy or Zomato
        cp = tx.get("counterparty", "").lower()
        if "swiggy" in cp or "zomato" in cp:
            ts = tx.get("timestamp")
            if ts:
                try:
                    # timestamp format: "2026-06-28T23:00:00Z"
                    hour_str = ts.split('T')[1].split(':')[0]
                    hour = int(hour_str)
                    if hour >= 23 or hour < 4:
                        tx["isImpulse"] = True
                except Exception:
                    pass

def calculate_metrics(transactions):
    total_income = 0.0
    total_expenses = 0.0
    total_expected_savings = 0.0
    
    category_totals = {
        "Food & Dining": 0.0,
        "Travel & Commute": 0.0,
        "Salary & Income": 0.0,
        "Miscellaneous": 0.0
    }
    
    # 1. "Ghost" Subscription Detector - Identify recurring footprints
    # Rules: (a) contains subscription keywords OR (b) has 2+ transactions with same counterparty & amount
    recurring_keywords = ['netflix', 'spotify', 'icloud', 'gym', 'autopay', 'subscription', 'renew', 'premium', 'membership', 'adobe', 'youtube']
    
    outbound_txs = [t for t in transactions if t.get("type") == "outbound"]
    merchant_amounts = {}
    for t in outbound_txs:
        cp = t.get("counterparty", "").lower()
        amt = t.get("amount", 0.0)
        key = (cp, amt)
        if key not in merchant_amounts:
            merchant_amounts[key] = []
        merchant_amounts[key].append(t.get("id"))
        
    recurring_ids = set()
    for key, ids in merchant_amounts.items():
        if len(ids) >= 2:
            for id_ in ids:
                recurring_ids.add(id_)
                
    recurring_total = 0.0
    
    # Calculate daily spend velocity (current date)
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    burn_rate_today = 0.0
    
    for tx in transactions:
        amount = tx.get("amount", 0.0)
        tx_type = tx.get("type", "outbound")
        cats = tx.get("categories", [tx.get("category", "Miscellaneous")])
        
        # Flag recurring
        cp_lower = tx.get("counterparty", "").lower()
        text_lower = tx.get("rawText", "").lower()
        is_rec = False
        if tx.get("id") in recurring_ids:
            is_rec = True
        elif tx_type == "outbound" and any(k in cp_lower or k in text_lower for k in recurring_keywords):
            is_rec = True
            
        tx["isRecurring"] = is_rec
        if is_rec:
            recurring_total += amount
            
        # Calculate income/expenses
        if tx_type == "inbound":
            total_income += amount
        else:
            total_expenses += amount
            ts = tx.get("timestamp", "")
            if ts and ts.startswith(today_str):
                burn_rate_today += amount
            
        # Split-allocate amount equally across all tags
        if cats:
            share = amount / len(cats)
            for cat in cats:
                if cat in category_totals:
                    category_totals[cat] += share
                else:
                    category_totals["Miscellaneous"] += share
            
        savings = tx.get("expectedSavings")
        if savings:
            total_expected_savings += savings.get("cashValue", 0.0)
            
    # Calculate active days from statement timestamps
    days = 1
    if transactions:
        timestamps = []
        for t in transactions:
            ts = t.get("timestamp")
            if ts:
                try:
                    dt = datetime.fromisoformat(ts.replace('Z', ''))
                    timestamps.append(dt)
                except Exception:
                    pass
        if timestamps:
            min_t = min(timestamps)
            max_t = datetime.utcnow()
            diff_days = (max_t - min_t).days + 1
            days = max(1, diff_days)
            
    category_daily_averages = {
        k: round(v / days, 2) for k, v in category_totals.items()
    }
    
    # Compute pending splits (money owed to user by others)
    pending_splits_total = 0.0
    pending_splits_count = 0
    for tx in transactions:
        split = tx.get("splitInfo")
        if split and split.get("paymentStatus") != "Settled":
            people = split.get("people", 2)
            share = split.get("amountPerPerson", 0.0)
            pending_splits_total += share * (people - 1)
            pending_splits_count += 1
            
    # Overdraft Vibe Check Guardrail status check
    budgets = {
        "Food & Dining": 10000,
        "Travel & Commute": 8000,
        "Salary & Income": 50000,
        "Miscellaneous": 15000,
        "Today's Burn Rate": 5000
    }
    category_breached_status = {}
    for cat, total in category_totals.items():
        limit = budgets.get(cat, 999999)
        if total >= limit * 0.85:
            category_breached_status[cat] = True
            
    # Also check Today's Burn Rate limit:
    if burn_rate_today >= budgets["Today's Burn Rate"] * 0.85:
        category_breached_status["Today's Burn Rate"] = True
            
    return {
        "totalIncome": round(total_income, 2),
        "totalExpenses": round(total_expenses, 2),
        "netBalance": round(total_income - total_expenses, 2),
        "totalExpectedSavings": round(total_expected_savings, 2),
        "categoryTotals": {k: round(v, 2) for k, v in category_totals.items()},
        "dailyExpenseAvg": round(total_expenses / days, 2),
        "dailyIncomeAvg": round(total_income / days, 2),
        "categoryDailyAverages": category_daily_averages,
        "activeDays": days,
        "burnRateToday": round(burn_rate_today, 2),
        "todayDateStr": today_str,
        "recurringTotal": round(recurring_total, 2),
        "pendingSplitsTotal": round(pending_splits_total, 2),
        "pendingSplitsCount": pending_splits_count,
        "categoryBreachedStatus": category_breached_status
    }

def initialize_seed_data():
    global transactions_db
    raw_texts = [
        "Received Rs. 48,000 from AlphaCorp Tech stipend",
        "Paid Rs. 280 to Zomato for Lunch",
        "Sent Rs. 420 to fasttag@netc for toll ride",
        "Spent Rs. 1,500 on Swiggy midnight cravings (Cashback active)",
        "Received Rs. 1,200 from Amit for dinner split",
        "Paid Rs. 120 to local Kirana Store",
        "Paid Rs. 1,850 to Amazon for shopping",
        "Spent Rs. 80 to travelcard@oxigen (Cashback active)"
    ]
    
    transactions_db = []
    base_time = datetime.utcnow() - timedelta(days=2)
    
    for i, raw_text in enumerate(raw_texts):
        tx = parse_upi_message(raw_text)
        tx["id"] = f"tx_{i+1}"
        # Space out times to simulate a chronological timeline
        tx_time = base_time + timedelta(hours=i*6)
        tx["timestamp"] = tx_time.isoformat() + 'Z'
        evaluate_impulse_tx(tx)
        transactions_db.append(tx)
        
    # Sort chronologically by timestamp (newest first for statements timeline)
    transactions_db.sort(key=lambda x: x["timestamp"], reverse=True)

# Initialize seed data on startup
initialize_seed_data()

# REST API routes
@app.route('/api/transactions', methods=['GET'])
def get_transactions():
    metrics = calculate_metrics(transactions_db)
    return jsonify({
        "transactions": transactions_db,
        "metrics": metrics
    })

@app.route('/api/transactions', methods=['POST'])
def add_transaction():
    data = request.json
    if not data or 'rawText' not in data:
        return jsonify({"error": "Missing rawText field"}), 400
    
    raw_text = data['rawText']
    tx = parse_upi_message(raw_text)
    tx["id"] = generate_id()
    evaluate_impulse_tx(tx)
    
    transactions_db.insert(0, tx) # Insert at beginning so it appears at top of chronological timeline
    metrics = calculate_metrics(transactions_db)
    
    return jsonify({
        "transaction": tx,
        "metrics": metrics
    }), 201

@app.route('/api/transactions/<tx_id>/category', methods=['PATCH'])
def update_transaction_category(tx_id):
    data = request.json
    if not data or ('category' not in data and 'categories' not in data):
        return jsonify({"error": "Missing category or categories field"}), 400
    
    cats = data.get("categories")
    if not cats:
        cats = [data.get("category")]
        
    valid_categories = ["Food & Dining", "Travel & Commute", "Salary & Income", "Miscellaneous"]
    for c in cats:
        if c not in valid_categories:
            return jsonify({"error": f"Invalid category {c}. Must be one of {valid_categories}"}), 400
        
    tx_found = None
    for tx in transactions_db:
        if tx["id"] == tx_id:
            tx["categories"] = cats
            tx["category"] = cats[0] if cats else "Miscellaneous"
            tx_found = tx
            break
            
    if not tx_found:
        return jsonify({"error": "Transaction not found"}), 404
        
    metrics = calculate_metrics(transactions_db)
    return jsonify({
        "transaction": tx_found,
        "metrics": metrics
    })

@app.route('/api/transactions/<tx_id>/split', methods=['POST'])
def split_transaction_bill(tx_id):
    data = request.json
    if not data or 'people' not in data:
        return jsonify({"error": "Missing people field"}), 400
    try:
        people = int(data['people'])
    except ValueError:
        return jsonify({"error": "Invalid people value"}), 400
        
    if people < 2:
        return jsonify({"error": "Must split with at least 2 people"}), 400
        
    tx_found = None
    for tx in transactions_db:
        if tx["id"] == tx_id:
            amount_per_person = round(tx["amount"] / people, 2)
            clean_cp = re.sub(r'[^a-zA-Z0-9]', '', tx.get("counterparty", "friend")).lower()
            if not clean_cp:
                clean_cp = "friend"
            upi_url = f"upi://pay?pa={clean_cp}@upi&pn=Split&am={amount_per_person}&cu=INR"
            
            tx["splitInfo"] = {
                "people": people,
                "amountPerPerson": amount_per_person,
                "upiIntentUrl": upi_url,
                "paymentStatus": "Pending Settlement"
            }
            tx_found = tx
            break
            
    if not tx_found:
        return jsonify({"error": "Transaction not found"}), 404
        
    metrics = calculate_metrics(transactions_db)
    return jsonify({
        "transaction": tx_found,
        "metrics": metrics
    })

@app.route('/api/transactions/<tx_id>/split/status', methods=['PATCH'])
def update_split_status(tx_id):
    data = request.json
    if not data or 'status' not in data:
        return jsonify({"error": "Missing status field"}), 400
    status = data['status']
    
    tx_found = None
    for tx in transactions_db:
        if tx["id"] == tx_id and "splitInfo" in tx:
            tx["splitInfo"]["paymentStatus"] = status
            tx_found = tx
            break
            
    if not tx_found:
        return jsonify({"error": "Transaction or split info not found"}), 404
        
    metrics = calculate_metrics(transactions_db)
    return jsonify({
        "transaction": tx_found,
        "metrics": metrics
    })

@app.route('/api/transactions/reset', methods=['POST'])
def reset_transactions():
    initialize_seed_data()
    metrics = calculate_metrics(transactions_db)
    return jsonify({
        "transactions": transactions_db,
        "metrics": metrics
    })

# Serve Static Files
@app.route('/')
def serve_index():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:path>')
def serve_file(path):
    if path != "" and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, 'index.html')

if __name__ == '__main__':
    # Ensure static directory exists
    os.makedirs(app.static_folder, exist_ok=True)
    app.run(host='127.0.0.1', port=3000, debug=True)
