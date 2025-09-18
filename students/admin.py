from django.contrib import admin
from django.contrib.auth.models import User
from django.utils.html import format_html
from django.urls import reverse
from django.utils import timezone
from .models import Department, StudentProfile, StudentRegistrationLog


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
        'verification_status_badge', 'created_at'
    ]
    list_filter = [
        'verification_status', 'department', 'section', 'batch', 
        'created_at', 'verified_at'
    ]
    search_fields = [
        'student_id', 'user__first_name', 'user__last_name', 
        'user__email', 'section', 'batch'
    ]
    readonly_fields = [
        'created_at', 'updated_at', 'verified_at', 'verified_by'
    ]
    fieldsets = (
        ('Student Information', {
            'fields': ('user', 'student_id', 'department', 'section', 'batch')
        }),
        ('Verification Status', {
            'fields': (
                'verification_status', 'verified_at', 'verified_by', 
                'rejection_reason'
            )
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
    verification_status_badge.short_description = 'Status'
    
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
        return False
