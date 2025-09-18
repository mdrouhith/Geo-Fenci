#!/usr/bin/env python
import os
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.contrib.auth.models import User
from students.models import StudentProfile, Department

print("🔍 Checking Available Users")
print("=" * 40)

# List all users
users = User.objects.all()
print(f"Total users in database: {users.count()}")

if users.exists():
    print("\n📋 Available users:")
    for user in users[:10]:  # Show first 10 users
        print(f"   Username: {user.username}, Email: {user.email}, Name: {user.get_full_name()}")
else:
    print("❌ No users found in database")

# Check if user 22311078 exists
user_22311078 = User.objects.filter(username='22311078').first()
if user_22311078:
    print(f"\n✅ User 22311078 exists: {user_22311078.get_full_name()}")
else:
    print("\n❌ User 22311078 does not exist")
    
    # Create the user
    print("\n🔧 Creating user 22311078...")
    
    # Get or create a department
    department = Department.objects.filter(code='CSE').first()
    if not department:
        department = Department.objects.create(
            name='Computer Science',
            code='CSE'
        )
    else:
        print(f"   Using existing department: {department.name}")
    
    # Create the user
    user = User.objects.create_user(
        username='22311078',
        email='22311078@student.vu.edu.bd',
        password='password123',
        first_name='Test',
        last_name='Student'
    )
    
    # Create student profile
    student_profile = StudentProfile.objects.create(
        user=user,
        student_id='22311078',
        department=department,
        section='A',
        batch='2023'
    )
    
    print(f"✅ User created successfully: {user.username} ({user.get_full_name()})")
    print(f"✅ Student profile created: ID {student_profile.student_id}")

print("\n" + "=" * 40)
print("✅ User check completed")