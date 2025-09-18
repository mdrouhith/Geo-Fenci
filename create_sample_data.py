#!/usr/bin/env python3
"""
Create sample data for Varendra University Student System
"""

import os
import sys
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from students.models import Department
from django.contrib.auth.models import User

def create_departments():
    """Create sample departments"""
    departments_data = [
        {'name': 'Computer Science & Engineering', 'code': 'CSE'},
        {'name': 'Electrical & Electronic Engineering', 'code': 'EEE'},
        {'name': 'Business Administration', 'code': 'BBA'},
        {'name': 'English', 'code': 'ENG'},
        {'name': 'Mathematics', 'code': 'MATH'},
        {'name': 'Physics', 'code': 'PHY'},
        {'name': 'Chemistry', 'code': 'CHEM'},
        {'name': 'Economics', 'code': 'ECON'},
    ]
    
    print("Creating departments...")
    created_count = 0
    
    for dept_data in departments_data:
        department, created = Department.objects.get_or_create(
            code=dept_data['code'],
            defaults={'name': dept_data['name']}
        )
        
        if created:
            print(f"✓ Created: {department.name} ({department.code})")
            created_count += 1
        else:
            print(f"- Exists: {department.name} ({department.code})")
    
    print(f"\n📊 Summary: {created_count} new departments created")
    return Department.objects.all().count()

def create_admin_user():
    """Create admin user if not exists"""
    print("\nChecking admin user...")
    
    if not User.objects.filter(username='admin').exists():
        admin_user = User.objects.create_superuser(
            username='admin',
            email='admin@varendra.edu.bd',
            password='admin123',
            first_name='System',
            last_name='Administrator'
        )
        print("✓ Admin user created (username: admin, password: admin123)")
    else:
        print("- Admin user already exists")

def main():
    """Main function to create sample data"""
    print("🎓 Varendra University - Sample Data Creator")
    print("=" * 50)
    
    try:
        # Create departments
        total_departments = create_departments()
        
        # Create admin user
        create_admin_user()
        
        print("\n" + "=" * 50)
        print("✅ Sample data creation completed!")
        print(f"📈 Total departments in system: {total_departments}")
        print("\n🔗 Next steps:")
        print("1. Access Django admin at: http://localhost:8000/admin/")
        print("2. Run API tests: python test_student_api.py")
        print("3. Test mobile app registration and login")
        
    except Exception as e:
        print(f"❌ Error creating sample data: {e}")
        sys.exit(1)

if __name__ == '__main__':
    main()