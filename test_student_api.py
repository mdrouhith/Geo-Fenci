#!/usr/bin/env python3
"""
Test script for Student Authentication API
Varendra University Student Login System
"""

import requests
import json
from datetime import datetime

# API Base URL
BASE_URL = 'http://localhost:8000/api/students'

def test_departments():
    """Test departments endpoint"""
    print("\n=== Testing Departments Endpoint ===")
    try:
        response = requests.get(f'{BASE_URL}/departments/')
        print(f"Status Code: {response.status_code}")
        if response.status_code == 200:
            departments = response.json()
            print(f"Departments found: {len(departments)}")
            for dept in departments:
                print(f"  - {dept['name']} ({dept['code']})")
        else:
            print(f"Error: {response.text}")
    except Exception as e:
        print(f"Error: {e}")

def test_student_registration():
    """Test student registration endpoint"""
    print("\n=== Testing Student Registration ===")
    
    # Sample registration data
    registration_data = {
        "username": "123456789",
        "email": "student@example.com",
        "password": "SecurePass123!",
        "password_confirm": "SecurePass123!",
        "first_name": "John",
        "last_name": "Doe",
        "student_id": "123456789",
        "section": "A",
        "batch": "2024",
        "department": 1  # Assuming department ID 1 exists
    }
    
    try:
        response = requests.post(
            f'{BASE_URL}/register/',
            json=registration_data,
            headers={'Content-Type': 'application/json'}
        )
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")

def test_student_login():
    """Test student login endpoint"""
    print("\n=== Testing Student Login ===")
    
    login_data = {
        "student_id": "123456789",
        "password": "SecurePass123!"
    }
    
    try:
        response = requests.post(
            f'{BASE_URL}/login/',
            json=login_data,
            headers={'Content-Type': 'application/json'}
        )
        print(f"Status Code: {response.status_code}")
        result = response.json()
        print(f"Response: {result}")
        
        if response.status_code == 200 and 'access' in result:
            return result['access']  # Return access token for further tests
    except Exception as e:
        print(f"Error: {e}")
    
    return None

def test_dashboard_data(access_token):
    """Test dashboard data endpoint with authentication"""
    print("\n=== Testing Dashboard Data ===")
    
    if not access_token:
        print("No access token available. Skipping dashboard test.")
        return
    
    try:
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }
        
        response = requests.get(f'{BASE_URL}/dashboard/', headers=headers)
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")

def test_password_reset():
    """Test password reset endpoint"""
    print("\n=== Testing Password Reset ===")
    
    reset_data = {
        "email": "student@example.com"
    }
    
    try:
        response = requests.post(
            f'{BASE_URL}/password-reset/',
            json=reset_data,
            headers={'Content-Type': 'application/json'}
        )
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")

def main():
    """Run all API tests"""
    print("🎓 Varendra University Student API Test Suite")
    print(f"⏰ Test started at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 50)
    
    # Test all endpoints
    test_departments()
    test_student_registration()
    access_token = test_student_login()
    test_dashboard_data(access_token)
    test_password_reset()
    
    print("\n" + "=" * 50)
    print("✅ API Test Suite Completed")
    print("\n📝 Notes:")
    print("- Registration requires admin verification before login")
    print("- Make sure to create departments in Django admin first")
    print("- Check Django server logs for detailed error information")

if __name__ == '__main__':
    main()