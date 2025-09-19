from rest_framework import status, generics, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str
from django.core.mail import send_mail
from django.conf import settings
from django.template.loader import render_to_string
from django.utils.html import strip_tags
from .models import Department, StudentProfile, StudentRegistrationLog
from .serializers import (
    DepartmentSerializer, StudentRegistrationSerializer, 
    StudentProfileSerializer, LoginSerializer,
    PasswordResetRequestSerializer, PasswordResetConfirmSerializer
)


class DepartmentListView(generics.ListAPIView):
    """List all departments for registration form"""
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [permissions.AllowAny]


class StudentRegistrationView(APIView):
    """Handle student registration"""
    permission_classes = [permissions.AllowAny]
    
    def post(self, request):
        serializer = StudentRegistrationSerializer(data=request.data)
        if serializer.is_valid():
            student_profile = serializer.save()
            
            # Send notification to admin (you can customize this)
            self._send_admin_notification(student_profile)
            
            return Response({
                'message': 'Registration successful! Your account is pending admin verification.',
                'student_id': student_profile.student_id,
                'status': 'pending_verification'
            }, status=status.HTTP_201_CREATED)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    def _send_admin_notification(self, student_profile):
        """Send email notification to admin about new registration"""
        try:
            subject = f'New Student Registration - {student_profile.student_id}'
            message = f"""
            A new student has registered and is awaiting verification:
            
            Name: {student_profile.user.get_full_name()}
            Student ID: {student_profile.student_id}
            Email: {student_profile.user.email}
            Department: {student_profile.department.name}
            Section: {student_profile.section}
            Batch: {student_profile.batch}
            
            Please log in to the admin panel to verify this registration.
            """
            
            # Send to admin email (you should configure this in settings)
            admin_email = getattr(settings, 'ADMIN_EMAIL', 'admin@varendra.edu.bd')
            send_mail(
                subject,
                message,
                settings.DEFAULT_FROM_EMAIL,
                [admin_email],
                fail_silently=True
            )
        except Exception as e:
            # Log the error but don't fail the registration
            print(f"Failed to send admin notification: {e}")


class StudentLoginView(APIView):
    """Handle student login"""
    permission_classes = [permissions.AllowAny]
    
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if serializer.is_valid():
            student_id = serializer.validated_data['student_id']
            password = serializer.validated_data['password']
            
            # Authenticate using student_id as username
            user = authenticate(username=student_id, password=password)
            
            if user:
                # Check if user has student profile
                if not hasattr(user, 'student_profile'):
                    return Response({
                        'error': 'Invalid student credentials.'
                    }, status=status.HTTP_401_UNAUTHORIZED)
                
                student_profile = user.student_profile
                
                # Check if student is verified
                if not student_profile.is_verified:
                    return Response({
                        'error': 'Your account is pending verification. Please contact admin.',
                        'status': student_profile.verification_status
                    }, status=status.HTTP_403_FORBIDDEN)
                
                # Generate JWT tokens
                refresh = RefreshToken.for_user(user)
                
                return Response({
                    'message': 'Login successful',
                    'access_token': str(refresh.access_token),
                    'refresh_token': str(refresh),
                    'user': {
                        'id': user.id,
                        'student_id': student_profile.student_id,
                        'full_name': user.get_full_name(),
                        'email': user.email,
                        'department': student_profile.department.name,
                        'section': student_profile.section,
                        'batch': student_profile.batch
                    }
                }, status=status.HTTP_200_OK)
            
            return Response({
                'error': 'Invalid student ID or password.'
            }, status=status.HTTP_401_UNAUTHORIZED)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class StudentProfileView(generics.RetrieveUpdateAPIView):
    """View and update student profile"""
    serializer_class = StudentProfileSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_object(self):
        return self.request.user.student_profile


class PasswordResetRequestView(APIView):
    """Handle password reset request"""
    permission_classes = [permissions.AllowAny]
    
    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        if serializer.is_valid():
            email = serializer.validated_data['email']
            user = User.objects.get(email=email)
            
            # Generate password reset token
            token = default_token_generator.make_token(user)
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            
            # Send password reset email
            self._send_password_reset_email(user, token, uid)
            
            return Response({
                'message': 'Password reset email sent successfully.'
            }, status=status.HTTP_200_OK)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    def _send_password_reset_email(self, user, token, uid):
        """Send password reset email"""
        try:
            reset_url = f"{settings.FRONTEND_URL}/reset-password/{uid}/{token}/"
            
            subject = 'Password Reset - Varendra University Student Portal'
            html_message = render_to_string('students/password_reset_email.html', {
                'user': user,
                'reset_url': reset_url,
            })
            plain_message = strip_tags(html_message)
            
            send_mail(
                subject,
                plain_message,
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
                html_message=html_message,
                fail_silently=False
            )
        except Exception as e:
            print(f"Failed to send password reset email: {e}")


class PasswordResetConfirmView(APIView):
    """Handle password reset confirmation"""
    permission_classes = [permissions.AllowAny]
    
    def post(self, request, uidb64, token):
        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response({
                'error': 'Invalid reset link.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        if not default_token_generator.check_token(user, token):
            return Response({
                'error': 'Invalid or expired reset link.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        serializer = PasswordResetConfirmSerializer(data=request.data)
        if serializer.is_valid():
            user.set_password(serializer.validated_data['new_password'])
            user.save()
            
            return Response({
                'message': 'Password reset successful. You can now login with your new password.'
            }, status=status.HTTP_200_OK)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def logout_view(request):
    """Handle user logout by blacklisting refresh token"""
    try:
        refresh_token = request.data.get('refresh_token')
        if refresh_token:
            token = RefreshToken(refresh_token)
            token.blacklist()
        
        return Response({
            'message': 'Logout successful.'
        }, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({
            'error': 'Invalid token.'
        }, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def change_password(request):
    """Handle secure password change for authenticated students"""
    try:
        current_password = request.data.get('current_password')
        new_password = request.data.get('new_password')
        confirm_password = request.data.get('confirm_password')
        
        # Validate required fields
        if not all([current_password, new_password, confirm_password]):
            return Response({
                'error': 'All fields are required.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Verify current password
        if not request.user.check_password(current_password):
            return Response({
                'error': 'Current password is incorrect.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Validate new password matches confirmation
        if new_password != confirm_password:
            return Response({
                'error': 'New password and confirmation do not match.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Validate password strength
        if len(new_password) < 8:
            return Response({
                'error': 'Password must be at least 8 characters long.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Check if new password is different from current
        if request.user.check_password(new_password):
            return Response({
                'error': 'New password must be different from current password.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Update password
        request.user.set_password(new_password)
        request.user.save()
        
        return Response({
            'message': 'Password changed successfully.'
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        return Response({
            'error': 'An error occurred while changing password.'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def dashboard_data(request):
    """Get dashboard data for authenticated student"""
    try:
        student_profile = request.user.student_profile
        
        # Get recent attendance sessions (if attendance app is available)
        recent_sessions = []
        if hasattr(request.user, 'attendance_sessions'):
            recent_sessions = request.user.attendance_sessions.order_by('-created_at')[:5]
        
        return Response({
            'student': StudentProfileSerializer(student_profile).data,
            'recent_sessions_count': len(recent_sessions),
            'welcome_message': f'Welcome back, {request.user.get_full_name()}!'
        }, status=status.HTTP_200_OK)
    
    except AttributeError:
        return Response({
            'error': 'Student profile not found.'
        }, status=status.HTTP_404_NOT_FOUND)
