from rest_framework import serializers
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from .models import Department, StudentProfile, StudentRegistrationLog


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ['id', 'name', 'code']


class StudentRegistrationSerializer(serializers.ModelSerializer):
    """Serializer for student registration"""
    first_name = serializers.CharField(max_length=30)
    last_name = serializers.CharField(max_length=30)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, validators=[validate_password])
    password_confirm = serializers.CharField(write_only=True)
    
    class Meta:
        model = StudentProfile
        fields = [
            'first_name', 'last_name', 'email', 'password', 'password_confirm',
            'student_id', 'section', 'batch', 'department'
        ]
    
    def validate_student_id(self, value):
        """Validate student ID format and uniqueness"""
        if not value.isdigit() or len(value) != 9:
            raise serializers.ValidationError(
                "Student ID must be exactly 9 digits."
            )
        
        if StudentProfile.objects.filter(student_id=value).exists():
            raise serializers.ValidationError(
                "A student with this ID already exists."
            )
        
        return value
    
    def validate_email(self, value):
        """Validate email uniqueness"""
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError(
                "A user with this email already exists."
            )
        return value
    
    def validate(self, attrs):
        """Validate password confirmation"""
        if attrs['password'] != attrs['password_confirm']:
            raise serializers.ValidationError(
                {"password_confirm": "Password fields didn't match."}
            )
        return attrs
    
    def create(self, validated_data):
        """Create user and student profile"""
        # Remove password_confirm from validated_data
        password_confirm = validated_data.pop('password_confirm')
        
        # Extract user fields
        user_data = {
            'first_name': validated_data.pop('first_name'),
            'last_name': validated_data.pop('last_name'),
            'email': validated_data.pop('email'),
            'username': validated_data['student_id'],  # Use student_id as username
        }
        password = validated_data.pop('password')
        
        # Create user
        user = User.objects.create_user(**user_data, password=password)
        
        # Create student profile
        student_profile = StudentProfile.objects.create(
            user=user,
            **validated_data
        )
        
        # Create registration log
        StudentRegistrationLog.objects.create(
            student=student_profile,
            action='registered',
            performed_by=user,
            notes='Student self-registration'
        )
        
        return student_profile


class StudentProfileSerializer(serializers.ModelSerializer):
    """Serializer for student profile display"""
    full_name = serializers.CharField(source='user.get_full_name', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)
    verification_status_display = serializers.CharField(
        source='get_verification_status_display', read_only=True
    )
    
    class Meta:
        model = StudentProfile
        fields = [
            'id', 'student_id', 'full_name', 'email', 'section', 'batch',
            'department', 'department_name', 'verification_status',
            'verification_status_display', 'verified_at', 'is_verified',
            'created_at', 'updated_at'
        ]
        read_only_fields = [
            'verification_status', 'verified_at', 'is_verified',
            'created_at', 'updated_at'
        ]


class LoginSerializer(serializers.Serializer):
    """Serializer for student login"""
    student_id = serializers.CharField(max_length=9)
    password = serializers.CharField(write_only=True)
    
    def validate_student_id(self, value):
        """Validate student ID format"""
        if not value.isdigit() or len(value) != 9:
            raise serializers.ValidationError(
                "Student ID must be exactly 9 digits."
            )
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    """Serializer for password reset request"""
    email = serializers.EmailField()
    
    def validate_email(self, value):
        """Validate that email exists and belongs to a verified student"""
        try:
            user = User.objects.get(email=value)
            if not hasattr(user, 'student_profile'):
                raise serializers.ValidationError(
                    "No student account found with this email."
                )
            if not user.student_profile.is_verified:
                raise serializers.ValidationError(
                    "Your account is not yet verified. Please contact admin."
                )
        except User.DoesNotExist:
            raise serializers.ValidationError(
                "No student account found with this email."
            )
        return value


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Serializer for password reset confirmation"""
    new_password = serializers.CharField(validators=[validate_password])
    new_password_confirm = serializers.CharField()
    
    def validate(self, attrs):
        """Validate password confirmation"""
        if attrs['new_password'] != attrs['new_password_confirm']:
            raise serializers.ValidationError(
                {"new_password_confirm": "Password fields didn't match."}
            )
        return attrs


class StudentRegistrationLogSerializer(serializers.ModelSerializer):
    """Serializer for registration logs"""
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    student_id = serializers.CharField(source='student.student_id', read_only=True)
    performed_by_name = serializers.CharField(source='performed_by.get_full_name', read_only=True)
    action_display = serializers.CharField(source='get_action_display', read_only=True)
    
    class Meta:
        model = StudentRegistrationLog
        fields = [
            'id', 'student_name', 'student_id', 'action', 'action_display',
            'performed_by_name', 'notes', 'timestamp'
        ]