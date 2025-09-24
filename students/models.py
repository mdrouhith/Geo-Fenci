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
    
    # Admin verification fields (manual approval by admin)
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
    
    # Student ID verification fields (barcode/mobile app verification)
    id_verified = models.BooleanField(
        default=False,
        help_text="Whether student has verified their ID through mobile app"
    )
    id_verified_at = models.DateTimeField(
        null=True, 
        blank=True,
        help_text="When the student ID was verified through mobile app"
    )
    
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


class StudentIDVerification(models.Model):
    """Model to track student ID verification status and history"""
    VERIFICATION_METHOD_CHOICES = [
        ('barcode', 'Barcode Scan'),
        ('manual', 'Manual Verification'),
        ('admin', 'Admin Override'),
    ]
    
    student = models.OneToOneField(
        StudentProfile, 
        on_delete=models.CASCADE, 
        related_name='id_verification'
    )
    is_verified = models.BooleanField(default=False)
    verification_method = models.CharField(
        max_length=20, 
        choices=VERIFICATION_METHOD_CHOICES,
        null=True,
        blank=True
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verification_data = models.JSONField(
        default=dict, 
        blank=True,
        help_text="Secure storage for verification metadata"
    )
    
    # Security and audit fields
    verification_ip = models.GenericIPAddressField(null=True, blank=True)
    verification_user_agent = models.TextField(blank=True)
    verification_attempts = models.PositiveIntegerField(default=0)
    last_attempt_at = models.DateTimeField(null=True, blank=True)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def mark_verified(self, method='barcode', ip_address=None, user_agent=None, metadata=None):
        """Mark student as verified with audit trail"""
        self.is_verified = True
        self.verification_method = method
        self.verified_at = timezone.now()
        self.verification_ip = ip_address
        self.verification_user_agent = user_agent or ''
        
        if metadata:
            self.verification_data.update(metadata)
        
        self.save()
        
        # Create audit log
        StudentIDVerificationLog.objects.create(
            verification=self,
            action='verified',
            ip_address=ip_address,
            user_agent=user_agent,
            metadata=metadata or {}
        )
    
    def record_attempt(self, ip_address=None, user_agent=None, success=False):
        """Record verification attempt"""
        self.verification_attempts += 1
        self.last_attempt_at = timezone.now()
        
        if not success:
            self.verification_ip = ip_address
            self.verification_user_agent = user_agent or ''
        
        self.save()
        
        # Create audit log
        StudentIDVerificationLog.objects.create(
            verification=self,
            action='attempt_success' if success else 'attempt_failed',
            ip_address=ip_address,
            user_agent=user_agent,
            metadata={'attempt_count': self.verification_attempts}
        )
    
    def __str__(self):
        status = "Verified" if self.is_verified else "Not Verified"
        return f"{self.student.student_id} - {status}"
    
    class Meta:
        ordering = ['-updated_at']
        verbose_name = 'Student ID Verification'
        verbose_name_plural = 'Student ID Verifications'


class StudentIDVerificationLog(models.Model):
    """Audit trail for student ID verification activities"""
    ACTION_CHOICES = [
        ('verified', 'ID Verified Successfully'),
        ('attempt_success', 'Verification Attempt - Success'),
        ('attempt_failed', 'Verification Attempt - Failed'),
        ('reset', 'Verification Status Reset'),
    ]
    
    verification = models.ForeignKey(
        StudentIDVerification, 
        on_delete=models.CASCADE, 
        related_name='logs'
    )
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.verification.student.student_id} - {self.get_action_display()}"
    
    class Meta:
        ordering = ['-timestamp']
        verbose_name = 'ID Verification Log'
        verbose_name_plural = 'ID Verification Logs'
