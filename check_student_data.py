#!/usr/bin/env python
import os
import sys
import django

# Add the project directory to Python path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from students.models import StudentProfile, StudentIDVerification
from django.contrib.auth.models import User

def check_student_data():
    print("=== STUDENT DATA ANALYSIS ===")
    print()
    
    # Check total students
    total_students = StudentProfile.objects.count()
    print(f"Total Students in Database: {total_students}")
    
    if total_students == 0:
        print("❌ NO STUDENTS FOUND IN DATABASE!")
        print("\nThis explains why ID verification is failing.")
        print("You need to:")
        print("1. Register students through the mobile app")
        print("2. Or create sample student data")
        print("3. Or import existing student data")
        return
    
    print("\n=== STUDENT LIST ===")
    students = StudentProfile.objects.select_related('user', 'department').all()[:10]
    
    for student in students:
        print(f"ID: {student.student_id} | Name: {student.user.get_full_name()} | Status: {student.verification_status}")
    
    if total_students > 10:
        print(f"... and {total_students - 10} more students")
    
    # Check for the specific ID mentioned in error
    target_id = "745585205"
    print(f"\n=== CHECKING FOR STUDENT ID: {target_id} ===")
    
    try:
        student = StudentProfile.objects.get(student_id=target_id)
        print(f"✅ FOUND: {student.user.get_full_name()} ({student.student_id})")
        print(f"   Status: {student.verification_status}")
        print(f"   Department: {student.department.name}")
        
        # Check ID verification record
        try:
            verification = StudentIDVerification.objects.get(student=student)
            print(f"   ID Verified: {verification.is_verified}")
            print(f"   Verification Method: {verification.verification_method}")
        except StudentIDVerification.DoesNotExist:
            print("   ⚠️  No ID verification record exists")
            
    except StudentProfile.DoesNotExist:
        print(f"❌ NOT FOUND: No student with ID {target_id}")
        print("\nThis is why the ID verification failed!")
        
        # Show similar IDs if any
        similar_ids = StudentProfile.objects.filter(student_id__contains=target_id[:6]).values_list('student_id', flat=True)
        if similar_ids:
            print(f"\nSimilar IDs found: {list(similar_ids)}")
    
    # Check verification records
    print("\n=== ID VERIFICATION RECORDS ===")
    verification_count = StudentIDVerification.objects.count()
    print(f"Total ID Verification Records: {verification_count}")
    
    verified_count = StudentIDVerification.objects.filter(is_verified=True).count()
    print(f"Verified Students: {verified_count}")
    
    if verification_count > 0:
        print("\nRecent verification attempts:")
        recent_verifications = StudentIDVerification.objects.select_related('student__user').order_by('-updated_at')[:5]
        for v in recent_verifications:
            status = "✅ Verified" if v.is_verified else "❌ Not Verified"
            print(f"  {v.student.student_id} - {status} (Attempts: {v.verification_attempts})")

if __name__ == "__main__":
    check_student_data()