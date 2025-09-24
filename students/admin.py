from django.contrib import admin
from django.contrib.auth.models import User
from django.utils.html import format_html
from django.urls import reverse
from django.utils import timezone
from .models import Department, StudentProfile, StudentRegistrationLog, StudentIDVerification


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'student_count', 'created_at']
    search_fields = ['name', 'code']
    ordering = ['name']
    
    def student_count(self, obj):
        return obj.students.count()
    student_count.short_description = 'Students'


class StudentRegistrationLogInline(admin.TabularInline):
    model = StudentRegistrationLog
    extra = 0
    readonly_fields = ['action', 'performed_by', 'notes', 'timestamp']
    can_delete = False
    
    def has_add_permission(self, request, obj=None):
        return False


@admin.register(StudentProfile)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = [
        'student_id', 'full_name', 'department', 'section', 'batch', 
        'verification_status_badge', 'id_verification_badge', 'created_at'
    ]
    list_filter = [
        'verification_status', 'id_verified', 'department', 'section', 'batch', 
        'created_at', 'verified_at', 'id_verified_at'
    ]
    search_fields = [
        'student_id', 'user__first_name', 'user__last_name', 
        'user__email', 'section', 'batch'
    ]
    readonly_fields = [
        'created_at', 'updated_at', 'verified_at', 'verified_by', 'id_verified_at'
    ]
    fieldsets = (
        ('Student Information', {
            'fields': ('user', 'student_id', 'department', 'section', 'batch')
        }),
        ('Admin Verification Status', {
            'fields': (
                'verification_status', 'verified_at', 'verified_by', 
                'rejection_reason'
            )
        }),
        ('ID Verification Status', {
            'fields': ('id_verified', 'id_verified_at')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        })
    )
    inlines = [StudentRegistrationLogInline]
    actions = ['approve_students', 'reject_students']
    
    def full_name(self, obj):
        return obj.user.get_full_name() or obj.user.username
    full_name.short_description = 'Full Name'
    
    def verification_status_badge(self, obj):
        colors = {
            'pending': '#ffc107',  # Yellow
            'approved': '#28a745',  # Green
            'rejected': '#dc3545',  # Red
        }
        color = colors.get(obj.verification_status, '#6c757d')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; '
            'border-radius: 3px; font-size: 11px; font-weight: bold;">{}</span>',
            color,
            obj.get_verification_status_display()
        )
    verification_status_badge.short_description = 'Admin Status'
    
    def id_verification_badge(self, obj):
        if obj.id_verified:
            color = '#28a745'  # Green
            text = 'ID Verified'
        else:
            color = '#dc3545'  # Red
            text = 'Not Verified'
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; '
            'border-radius: 3px; font-size: 11px; font-weight: bold;">{}</span>',
            color,
            text
        )
    id_verification_badge.short_description = 'ID Status'
    
    def approve_students(self, request, queryset):
        count = 0
        for student in queryset.filter(verification_status='pending'):
            student.approve(request.user)
            StudentRegistrationLog.objects.create(
                student=student,
                action='approved',
                performed_by=request.user,
                notes=f'Bulk approval by {request.user.username}'
            )
            count += 1
        
        self.message_user(
            request, 
            f'Successfully approved {count} student(s).'
        )
    approve_students.short_description = 'Approve selected students'
    
    def reject_students(self, request, queryset):
        count = 0
        for student in queryset.filter(verification_status='pending'):
            student.reject(request.user, 'Bulk rejection by admin')
            StudentRegistrationLog.objects.create(
                student=student,
                action='rejected',
                performed_by=request.user,
                notes=f'Bulk rejection by {request.user.username}'
            )
            count += 1
        
        self.message_user(
            request, 
            f'Successfully rejected {count} student(s).'
        )
    reject_students.short_description = 'Reject selected students'
    
    def get_queryset(self, request):
        return super().get_queryset(request).select_related(
            'user', 'department', 'verified_by'
        )


@admin.register(StudentRegistrationLog)
class StudentRegistrationLogAdmin(admin.ModelAdmin):
    list_display = [
        'student_id', 'student_name', 'action', 'performed_by', 'timestamp'
    ]
    list_filter = ['action', 'timestamp', 'performed_by']
    search_fields = [
        'student__student_id', 'student__user__first_name', 
        'student__user__last_name', 'performed_by__username'
    ]
    readonly_fields = ['student', 'action', 'performed_by', 'notes', 'timestamp']
    
    def student_id(self, obj):
        return obj.student.student_id
    student_id.short_description = 'Student ID'
    
    def student_name(self, obj):
        return obj.student.user.get_full_name() or obj.student.user.username
    student_name.short_description = 'Student Name'
    
    def has_add_permission(self, request):
        return False
    
    def has_change_permission(self, request, obj=None):
        return False
    
    def has_delete_permission(self, request, obj=None):
        return True


@admin.register(StudentIDVerification)
class StudentIDVerificationAdmin(admin.ModelAdmin):
    list_display = [
        'student_id', 'student_name', 'verification_status_badge', 
        'verification_method', 'verification_attempts', 'verified_at', 'created_at'
    ]
    list_filter = [
        'is_verified', 'verification_method', 'created_at', 'verified_at'
    ]
    search_fields = [
        'student__student_id', 'student__user__first_name', 
        'student__user__last_name', 'verification_ip'
    ]
    readonly_fields = [
        'student', 'verification_attempts', 'last_attempt_at', 
        'verification_ip', 'verification_user_agent', 'created_at', 'updated_at'
    ]
    fieldsets = (
        ('Student Information', {
            'fields': ('student',)
        }),
        ('Verification Status', {
            'fields': ('is_verified', 'verification_method', 'verified_at')
        }),
        ('Verification Data', {
            'fields': ('verification_data',),
            'classes': ('collapse',)
        }),
        ('Security & Audit', {
            'fields': (
                'verification_attempts', 'last_attempt_at', 
                'verification_ip', 'verification_user_agent'
            ),
            'classes': ('collapse',)
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        })
    )
    actions = ['mark_as_verified', 'reset_verification']
    
    def student_id(self, obj):
        return obj.student.student_id
    student_id.short_description = 'Student ID'
    
    def student_name(self, obj):
        return obj.student.user.get_full_name() or obj.student.user.username
    student_name.short_description = 'Student Name'
    
    def verification_status_badge(self, obj):
        if obj.is_verified:
            color = '#28a745'  # Green
            text = 'Verified'
        else:
            color = '#dc3545'  # Red
            text = 'Not Verified'
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; '
            'border-radius: 3px; font-size: 11px; font-weight: bold;">{}</span>',
            color,
            text
        )
    verification_status_badge.short_description = 'Status'
    
    def mark_as_verified(self, request, queryset):
        count = 0
        for verification in queryset.filter(is_verified=False):
            verification.mark_verified()
            count += 1
        
        self.message_user(
            request, 
            f'Successfully marked {count} verification(s) as verified.'
        )
    mark_as_verified.short_description = 'Mark selected as verified'
    
    def reset_verification(self, request, queryset):
        count = 0
        for verification in queryset:
            verification.is_verified = False
            verification.verified_at = None
            verification.verification_method = None
            verification.save()
            count += 1
        
        self.message_user(
            request, 
            f'Successfully reset {count} verification(s).'
        )
    reset_verification.short_description = 'Reset selected verifications'
    
    def get_queryset(self, request):
        return super().get_queryset(request).select_related(
            'student__user', 'student__department'
        )
    
    def has_add_permission(self, request):
        return False  # Prevent manual creation through admin
