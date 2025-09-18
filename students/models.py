from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone


class Department(models.Model):
    """Department model for organizing students"""
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=10, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.name} ({self.code})"
    
    class Meta:
        ordering = ['name']


class StudentProfile(models.Model):
    """Extended profile for students linked to Django User model"""
    VERIFICATION_STATUS_CHOICES = [
        ('pending', 'Pending Verification'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    ]
    
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='student_profile')
    student_id = models.CharField(max_length=9, unique=True, help_text="9-digit roll number")
    section = models.CharField(max_length=10)
    batch = models.CharField(max_length=10)
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='students')
    
    # Verification fields
    verification_status = models.CharField(
        max_length=10, 
        choices=VERIFICATION_STATUS_CHOICES, 
        default='pending'
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        User, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        related_name='verified_students'
    )
    rejection_reason = models.TextField(blank=True, null=True)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return f"{self.user.get_full_name()} ({self.student_id})"
    
    def approve(self, admin_user):
        """Approve student registration"""
        self.verification_status = 'approved'
        self.verified_at = timezone.now()
        self.verified_by = admin_user
        self.rejection_reason = None
        self.save()
    
    def reject(self, admin_user, reason):
        """Reject student registration"""
        self.verification_status = 'rejected'
        self.verified_by = admin_user
        self.rejection_reason = reason
        self.save()
    
    @property
    def is_verified(self):
        return self.verification_status == 'approved'
    
    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Student Profile'
        verbose_name_plural = 'Student Profiles'


class StudentRegistrationLog(models.Model):
    """Audit trail for student registration actions"""
    ACTION_CHOICES = [
        ('registered', 'Student Registered'),
        ('approved', 'Registration Approved'),
        ('rejected', 'Registration Rejected'),
        ('updated', 'Profile Updated'),
    ]
    
    student = models.ForeignKey(StudentProfile, on_delete=models.CASCADE, related_name='logs')
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    performed_by = models.ForeignKey(User, on_delete=models.CASCADE)
    notes = models.TextField(blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.student.student_id} - {self.get_action_display()} by {self.performed_by.username}"
    
    class Meta:
        ordering = ['-timestamp']
        verbose_name = 'Registration Log'
        verbose_name_plural = 'Registration Logs'
