#!/usr/bin/env python3
"""
Security Test Suite for Varendra University Student Login System
Tests authentication, authorization, input validation, and security measures
"""

import requests
import json
from datetime import datetime
import time

# API Base URL
BASE_URL = 'http://localhost:8000/api/students'

class SecurityTester:
    def __init__(self):
        self.test_results = []
        self.access_token = None
    
    def log_test(self, test_name, passed, details=""):
        """Log test results"""
        status = "✅ PASS" if passed else "❌ FAIL"
        self.test_results.append({
            'test': test_name,
            'passed': passed,
            'details': details
        })
        print(f"{status} {test_name}")
        if details:
            print(f"    {details}")
    
    def test_sql_injection(self):
        """Test SQL injection vulnerabilities"""
        print("\n🔍 Testing SQL Injection Protection")
        
        # Test SQL injection in login
        malicious_payloads = [
            "'; DROP TABLE students_studentprofile; --",
            "' OR '1'='1",
            "admin'--",
            "' UNION SELECT * FROM auth_user--"
        ]
        
        for payload in malicious_payloads:
            try:
                response = requests.post(
                    f'{BASE_URL}/login/',
                    json={
                        "student_id": payload,
                        "password": "test123"
                    },
                    headers={'Content-Type': 'application/json'}
                )
                
                # Should return 401 or 400, not 500 (which might indicate SQL error)
                if response.status_code in [400, 401]:
                    self.log_test(f"SQL Injection Protection (payload: {payload[:20]}...)", True, "Properly rejected malicious input")
                else:
                    self.log_test(f"SQL Injection Protection (payload: {payload[:20]}...)", False, f"Unexpected status: {response.status_code}")
            except Exception as e:
                self.log_test(f"SQL Injection Protection (payload: {payload[:20]}...)", False, f"Error: {e}")
    
    def test_xss_protection(self):
        """Test XSS protection in registration"""
        print("\n🔍 Testing XSS Protection")
        
        xss_payloads = [
            "<script>alert('XSS')</script>",
            "javascript:alert('XSS')",
            "<img src=x onerror=alert('XSS')>",
            "';alert('XSS');//"
        ]
        
        for payload in xss_payloads:
            try:
                response = requests.post(
                    f'{BASE_URL}/register/',
                    json={
                        "username": f"test{int(time.time())}",
                        "email": "test@example.com",
                        "password": "SecurePass123!",
                        "password_confirm": "SecurePass123!",
                        "first_name": payload,
                        "last_name": "Test",
                        "student_id": f"TEST{int(time.time())}",
                        "section": "A",
                        "batch": "2024",
                        "department": 1
                    },
                    headers={'Content-Type': 'application/json'}
                )
                
                # Check if XSS payload is properly escaped/rejected
                if response.status_code == 201:
                    response_text = response.text
                    if payload in response_text and '<script>' in payload:
                        self.log_test(f"XSS Protection (payload: {payload[:20]}...)", False, "XSS payload not properly escaped")
                    else:
                        self.log_test(f"XSS Protection (payload: {payload[:20]}...)", True, "XSS payload properly handled")
                else:
                    self.log_test(f"XSS Protection (payload: {payload[:20]}...)", True, "Malicious input rejected")
            except Exception as e:
                self.log_test(f"XSS Protection (payload: {payload[:20]}...)", False, f"Error: {e}")
    
    def test_password_security(self):
        """Test password security requirements"""
        print("\n🔍 Testing Password Security")
        
        weak_passwords = [
            "123",
            "password",
            "12345678",
            "qwerty",
            "abc123"
        ]
        
        for weak_pass in weak_passwords:
            try:
                response = requests.post(
                    f'{BASE_URL}/register/',
                    json={
                        "username": f"weakpass{int(time.time())}",
                        "email": "weakpass@example.com",
                        "password": weak_pass,
                        "password_confirm": weak_pass,
                        "first_name": "Test",
                        "last_name": "User",
                        "student_id": f"WEAK{int(time.time())}",
                        "section": "A",
                        "batch": "2024",
                        "department": 1
                    },
                    headers={'Content-Type': 'application/json'}
                )
                
                if response.status_code == 400:
                    self.log_test(f"Password Security (weak: {weak_pass})", True, "Weak password properly rejected")
                else:
                    self.log_test(f"Password Security (weak: {weak_pass})", False, f"Weak password accepted: {response.status_code}")
            except Exception as e:
                self.log_test(f"Password Security (weak: {weak_pass})", False, f"Error: {e}")
    
    def test_rate_limiting(self):
        """Test rate limiting on login attempts"""
        print("\n🔍 Testing Rate Limiting")
        
        # Attempt multiple rapid login requests
        rapid_attempts = 0
        blocked_attempts = 0
        
        for i in range(10):
            try:
                response = requests.post(
                    f'{BASE_URL}/login/',
                    json={
                        "student_id": "nonexistent",
                        "password": "wrongpassword"
                    },
                    headers={'Content-Type': 'application/json'}
                )
                rapid_attempts += 1
                
                if response.status_code == 429:  # Too Many Requests
                    blocked_attempts += 1
                    
            except Exception as e:
                pass
        
        if blocked_attempts > 0:
            self.log_test("Rate Limiting", True, f"Rate limiting active: {blocked_attempts}/{rapid_attempts} requests blocked")
        else:
            self.log_test("Rate Limiting", False, "No rate limiting detected - potential brute force vulnerability")
    
    def test_authorization(self):
        """Test authorization controls"""
        print("\n🔍 Testing Authorization Controls")
        
        # Test accessing protected endpoints without token
        protected_endpoints = [
            '/dashboard/',
            '/profile/',
            '/logout/'
        ]
        
        for endpoint in protected_endpoints:
            try:
                response = requests.get(f'{BASE_URL}{endpoint}')
                
                if response.status_code == 401:
                    self.log_test(f"Authorization ({endpoint})", True, "Properly requires authentication")
                else:
                    self.log_test(f"Authorization ({endpoint})", False, f"Accessible without auth: {response.status_code}")
            except Exception as e:
                self.log_test(f"Authorization ({endpoint})", False, f"Error: {e}")
    
    def test_input_validation(self):
        """Test input validation"""
        print("\n🔍 Testing Input Validation")
        
        # Test invalid email formats
        invalid_emails = [
            "notanemail",
            "@domain.com",
            "user@",
            "user..name@domain.com"
        ]
        
        for email in invalid_emails:
            try:
                response = requests.post(
                    f'{BASE_URL}/register/',
                    json={
                        "username": f"invalid{int(time.time())}",
                        "email": email,
                        "password": "SecurePass123!",
                        "password_confirm": "SecurePass123!",
                        "first_name": "Test",
                        "last_name": "User",
                        "student_id": f"INV{int(time.time())}",
                        "section": "A",
                        "batch": "2024",
                        "department": 1
                    },
                    headers={'Content-Type': 'application/json'}
                )
                
                if response.status_code == 400:
                    self.log_test(f"Email Validation ({email})", True, "Invalid email properly rejected")
                else:
                    self.log_test(f"Email Validation ({email})", False, f"Invalid email accepted: {response.status_code}")
            except Exception as e:
                self.log_test(f"Email Validation ({email})", False, f"Error: {e}")
    
    def test_csrf_protection(self):
        """Test CSRF protection"""
        print("\n🔍 Testing CSRF Protection")
        
        # Test requests without proper headers
        try:
            response = requests.post(
                f'{BASE_URL}/login/',
                data=json.dumps({
                    "student_id": "test123",
                    "password": "test123"
                }),
                headers={'Content-Type': 'text/plain'}  # Wrong content type
            )
            
            if response.status_code in [400, 403, 415]:
                self.log_test("CSRF Protection", True, "Properly validates request headers")
            else:
                self.log_test("CSRF Protection", False, f"Accepts suspicious requests: {response.status_code}")
        except Exception as e:
            self.log_test("CSRF Protection", False, f"Error: {e}")
    
    def run_all_tests(self):
        """Run all security tests"""
        print("🔒 Varendra University - Security Test Suite")
        print(f"⏰ Test started at: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print("=" * 60)
        
        # Run all security tests
        self.test_sql_injection()
        self.test_xss_protection()
        self.test_password_security()
        self.test_rate_limiting()
        self.test_authorization()
        self.test_input_validation()
        self.test_csrf_protection()
        
        # Generate summary
        print("\n" + "=" * 60)
        print("📊 SECURITY TEST SUMMARY")
        print("=" * 60)
        
        passed_tests = sum(1 for result in self.test_results if result['passed'])
        total_tests = len(self.test_results)
        
        print(f"✅ Passed: {passed_tests}/{total_tests} tests")
        print(f"❌ Failed: {total_tests - passed_tests}/{total_tests} tests")
        
        if total_tests - passed_tests > 0:
            print("\n⚠️  FAILED TESTS:")
            for result in self.test_results:
                if not result['passed']:
                    print(f"  - {result['test']}: {result['details']}")
        
        print("\n🔐 SECURITY RECOMMENDATIONS:")
        print("  1. Implement rate limiting for login attempts")
        print("  2. Add CAPTCHA for repeated failed attempts")
        print("  3. Enable HTTPS in production")
        print("  4. Implement session timeout")
        print("  5. Add audit logging for security events")
        print("  6. Regular security updates and patches")
        
        security_score = (passed_tests / total_tests) * 100
        print(f"\n🎯 OVERALL SECURITY SCORE: {security_score:.1f}%")
        
        if security_score >= 90:
            print("🟢 EXCELLENT - System shows strong security measures")
        elif security_score >= 75:
            print("🟡 GOOD - System has adequate security with room for improvement")
        elif security_score >= 60:
            print("🟠 FAIR - System needs security improvements")
        else:
            print("🔴 POOR - System has significant security vulnerabilities")

def main():
    """Main function to run security tests"""
    tester = SecurityTester()
    tester.run_all_tests()

if __name__ == '__main__':
    main()