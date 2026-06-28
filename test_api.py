import urllib.request
import json

def make_request(url, method='GET', data=None):
    req = urllib.request.Request(url, method=method)
    if data:
        req.add_header('Content-Type', 'application/json')
        json_data = json.dumps(data).encode('utf-8')
    else:
        json_data = None
        
    try:
        with urllib.request.urlopen(req, data=json_data) as response:
            return json.loads(response.read().decode())
    except Exception as e:
        print(f"Error making request to {url}: {e}")
        return None

def test_api():
    base_url = "http://127.0.0.1:3000/api/transactions"
    
    print("--- 1. Resetting Data ---")
    reset_res = make_request(f"{base_url}/reset", method='POST')
    if reset_res:
        print("Reset successful. Initial transaction count:", len(reset_res['transactions']))
        print("Initial Metrics:")
        print(json.dumps(reset_res['metrics'], indent=2))
    
    print("\n--- 2. Testing Ingestion & Automatic Keyword Tagging ---")
    
    # Test case A: Swiggy (Food & Dining + Reward Partner)
    print("\nTesting: Ingesting 'Spent Rs. 500 on Swiggy dinner'")
    res_a = make_request(base_url, method='POST', data={"rawText": "Spent Rs. 500 on Swiggy dinner"})
    if res_a:
        tx = res_a['transaction']
        print(f"Parsed Description: {tx['description']}")
        print(f"Parsed Category: {tx['category']} (Expected: Food & Dining)")
        print(f"Parsed Type: {tx['type']} (Expected: outbound)")
        print(f"Parsed Amount: {tx['amount']} (Expected: 500.0)")
        print(f"Expected Savings: {tx['expectedSavings']} (Expected: 25.0 cashValue / 1000 points)")
        print(f"New Total Expenses: {res_a['metrics']['totalExpenses']}")

    # Test case B: Uber (Travel + Reward Partner)
    print("\nTesting: Ingesting 'Sent Rs. 650 to Uber on UPI'")
    res_b = make_request(base_url, method='POST', data={"rawText": "Sent Rs. 650 to Uber on UPI"})
    if res_b:
        tx = res_b['transaction']
        print(f"Parsed Description: {tx['description']}")
        print(f"Parsed Category: {tx['category']} (Expected: Travel & Commute)")
        print(f"Expected Savings: {tx['expectedSavings']} (Expected: 32.5 cashValue / 1300 points)")
        
    # Test case C: Cashback keyword (Reward Eligible)
    print("\nTesting: Ingesting 'Paid Rs. 1000 to BigBasket (Cashback eligible)'")
    res_c = make_request(base_url, method='POST', data={"rawText": "Paid Rs. 1000 to BigBasket (Cashback eligible)"})
    if res_c:
        tx = res_c['transaction']
        print(f"Parsed Description: {tx['description']}")
        print(f"Expected Savings: {tx['expectedSavings']} (Expected: 50.0 cashValue / 2000 points)")
        
    # Test case D: Salary Inflow
    print("\nTesting: Ingesting 'Salary credited Rs. 25000 from Employer'")
    res_d = make_request(base_url, method='POST', data={"rawText": "Salary credited Rs. 25000 from Employer"})
    if res_d:
        tx = res_d['transaction']
        print(f"Parsed Description: {tx['description']}")
        print(f"Parsed Category: {tx['category']} (Expected: Salary & Income)")
        print(f"Parsed Type: {tx['type']} (Expected: inbound)")
        print(f"Expected Savings: {tx['expectedSavings']} (Expected: None)")
        print(f"New Total Income: {res_d['metrics']['totalIncome']}")

    # Test case D2: Multi-tag Ingestion
    print("\nTesting: Ingesting 'Paid Rs. 450 to Zomato at Mumbai Airport for dinner'")
    res_d2 = make_request(base_url, method='POST', data={"rawText": "Paid Rs. 450 to Zomato at Mumbai Airport for dinner"})
    if res_d2:
        tx = res_d2['transaction']
        print(f"Parsed Description: {tx['description']}")
        print(f"Parsed Categories: {tx['categories']} (Expected: ['Food & Dining', 'Travel & Commute'])")
        print(f"Split-Allocation Check:")
        print(json.dumps(res_d2['metrics']['categoryTotals'], indent=2))

    # Test case E: Misc Inbound
    print("\nTesting: Ingesting 'Received Rs. 800 from Friend'")
    res_e = make_request(base_url, method='POST', data={"rawText": "Received Rs. 800 from Friend"})
    if res_e:
        tx = res_e['transaction']
        print(f"Parsed Description: {tx['description']}")
        print(f"Parsed Category: {tx['category']} (Expected: Miscellaneous)")
        print(f"Parsed Type: {tx['type']} (Expected: inbound)")

    print("\n--- 3. Testing Category Override PATCH ---")
    # Let's override the last transaction's category from Miscellaneous to Travel & Commute
    if res_e:
        tx_id = res_e['transaction']['id']
        print(f"Overriding transaction {tx_id} category to Travel & Commute")
        patch_res = make_request(f"{base_url}/{tx_id}/category", method='PATCH', data={"category": "Travel & Commute"})
        if patch_res:
            print("PATCH successful.")
            print(f"New Category: {patch_res['transaction']['category']} (Expected: Travel & Commute)")
            print("Updated Metrics Category Totals:")
            print(json.dumps(patch_res['metrics']['categoryTotals'], indent=2))
            
            # Split Bill Test Case
            print(f"\nTesting: Splitting bill for transaction {tx_id} 4 ways")
            split_res = make_request(f"{base_url}/{tx_id}/split", method='POST', data={"people": 4})
            if split_res:
                print("Split successful.")
                print("Split Info:")
                print(json.dumps(split_res['transaction']['splitInfo'], indent=2))
                print(f"Metrics - Pending Splits Total: {split_res['metrics']['pendingSplitsTotal']}")
                print(f"Metrics - Pending Splits Count: {split_res['metrics']['pendingSplitsCount']}")
                
                # Test Settle status update
                print(f"\nTesting: Settling split bill for transaction {tx_id}")
                settle_res = make_request(f"{base_url}/{tx_id}/split/status", method='PATCH', data={"status": "Settled"})
                if settle_res:
                    print("Settle PATCH successful.")
                    print("New Split Info:")
                    print(json.dumps(settle_res['transaction']['splitInfo'], indent=2))
                    print(f"Metrics - Pending Splits Total: {settle_res['metrics']['pendingSplitsTotal']}")
                    print(f"Metrics - Pending Splits Count: {settle_res['metrics']['pendingSplitsCount']}")

if __name__ == "__main__":
    test_api()
