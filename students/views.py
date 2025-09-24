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
from .models import Department, StudentProfile, StudentRegistrationLog, StudentIDVerification, StudentIDVerificationLog
from .serializers import (
    DepartmentSerializer, StudentRegistrationSerializer, 
    StudentProfileSerializer, LoginSerializer,
    PasswordResetRequestSerializer, PasswordResetConfirmSerializer
)
# Security-conscious image and barcode processing imports
import cv2
from PIL import Image
import io
import re
import numpy as np
from pyzbar import pyzbar
import traceback
import logging

# Configure logging for barcode operations
logger = logging.getLogger(__name__)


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


class VerifyBarcodeView(APIView):
    """Accept an image upload, decode barcode, and verify against StudentProfile"""
    permission_classes = [permissions.IsAuthenticated]

    def _detect_and_crop_card(self, cv_img):
        """Automatically detect and crop ID card from image using multiple detection strategies"""
        try:
            gray = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY)
            
            # Strategy 1: Enhanced edge detection with multiple thresholds
            for low_thresh, high_thresh in [(30, 100), (50, 150), (80, 200)]:
                # Apply different blur levels
                for blur_size in [(3, 3), (5, 5), (7, 7)]:
                    blurred = cv2.GaussianBlur(gray, blur_size, 0)
                    
                    # Edge detection with current parameters
                    edges = cv2.Canny(blurred, low_thresh, high_thresh, apertureSize=3)
                    
                    # Morphological operations to close gaps
                    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
                    edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
                    
                    # Find contours
                    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                    
                    if not contours:
                        continue
                        
                    # Sort contours by area (largest first)
                    contours = sorted(contours, key=cv2.contourArea, reverse=True)
                    
                    for contour in contours[:15]:  # Check more contours
                        area = cv2.contourArea(contour)
                        img_area = cv_img.shape[0] * cv_img.shape[1]
                        
                        # More flexible area threshold
                        if area < img_area * 0.05:  # Skip very small contours
                            continue
                            
                        # Try different epsilon values for polygon approximation
                        for eps_factor in [0.01, 0.02, 0.03, 0.04]:
                            epsilon = eps_factor * cv2.arcLength(contour, True)
                            approx = cv2.approxPolyDP(contour, epsilon, True)
                            
                            # Accept 4-8 corners (more flexible)
                            if 4 <= len(approx) <= 8:
                                # Get bounding rectangle
                                rect = cv2.minAreaRect(contour)
                                box = cv2.boxPoints(rect)
                                box = np.int0(box)
                                
                                # Check aspect ratio with wider range
                                width = rect[1][0]
                                height = rect[1][1]
                                if width > 0 and height > 0:
                                    aspect_ratio = max(width, height) / min(width, height)
                                    
                                    # More flexible aspect ratio for ID cards
                                    if 1.2 <= aspect_ratio <= 2.5:
                                        print(f"Card detected with aspect ratio: {aspect_ratio:.2f}")
                                        # Perform perspective correction
                                        corrected = self._perspective_correct(cv_img, box)
                                        if corrected is not None:
                                            return corrected
            
            # Strategy 2: Fallback - use largest rectangular contour regardless of strict criteria
            print("Trying fallback detection strategy...")
            blurred = cv2.GaussianBlur(gray, (5, 5), 0)
            edges = cv2.Canny(blurred, 50, 150)
            
            # Dilate to connect broken edges
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
            edges = cv2.dilate(edges, kernel, iterations=1)
            
            contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            
            if contours:
                # Get the largest contour
                largest_contour = max(contours, key=cv2.contourArea)
                area = cv2.contourArea(largest_contour)
                img_area = cv_img.shape[0] * cv_img.shape[1]
                
                if area > img_area * 0.03:  # Very lenient threshold
                    rect = cv2.minAreaRect(largest_contour)
                    box = cv2.boxPoints(rect)
                    box = np.int0(box)
                    
                    print(f"Fallback: Using largest contour with area ratio: {area/img_area:.3f}")
                    corrected = self._perspective_correct(cv_img, box)
                    if corrected is not None:
                        return corrected
            
            print("No suitable card contour found, using center crop as final fallback")
            # Strategy 3: Final fallback - intelligent center crop
            h, w = cv_img.shape[:2]
            
            # Assume card is in center 80% of image with typical ID card ratio
            crop_ratio = 0.8
            card_aspect = 1.6  # Typical ID card aspect ratio
            
            if w > h:  # Landscape orientation
                crop_h = int(h * crop_ratio)
                crop_w = int(crop_h * card_aspect)
            else:  # Portrait orientation  
                crop_w = int(w * crop_ratio)
                crop_h = int(crop_w / card_aspect)
                
            # Ensure crop dimensions don't exceed image
            crop_w = min(crop_w, w)
            crop_h = min(crop_h, h)
            
            # Center the crop
            start_x = (w - crop_w) // 2
            start_y = (h - crop_h) // 2
            
            cropped = cv_img[start_y:start_y+crop_h, start_x:start_x+crop_w]
            print(f"Applied center crop: {crop_w}x{crop_h}")
            return cropped
            
        except Exception as e:
            print(f"Card detection error: {e}")
            return None
    
    def _perspective_correct(self, img, corners):
        """Apply perspective correction to straighten the card with improved corner handling"""
        try:
            # Ensure corners is the right shape and type
            if corners.shape != (4, 2):
                corners = corners.reshape(4, 2)
            corners = corners.astype(np.float32)
            
            # Sort corners in clockwise order starting from top-left
            # Calculate center point
            center = np.mean(corners, axis=0)
            
            # Sort by angle from center
            def angle_from_center(point):
                return np.arctan2(point[1] - center[1], point[0] - center[0])
            
            # Sort corners by angle (clockwise from top-left)
            corners_with_angles = [(corner, angle_from_center(corner)) for corner in corners]
            corners_with_angles.sort(key=lambda x: x[1])
            
            # Reorder to: top-left, top-right, bottom-right, bottom-left
            sorted_corners = np.array([corner for corner, _ in corners_with_angles])
            
            # Find top-left (smallest x+y), top-right (largest x-y), etc.
            sums = sorted_corners.sum(axis=1)
            diffs = np.diff(sorted_corners, axis=1).flatten()
            
            top_left = sorted_corners[np.argmin(sums)]
            bottom_right = sorted_corners[np.argmax(sums)]
            top_right = sorted_corners[np.argmin(diffs)]
            bottom_left = sorted_corners[np.argmax(diffs)]
            
            ordered_corners = np.array([top_left, top_right, bottom_right, bottom_left], dtype=np.float32)
            
            # Calculate card dimensions with safety checks
            width1 = np.linalg.norm(ordered_corners[0] - ordered_corners[1])
            width2 = np.linalg.norm(ordered_corners[3] - ordered_corners[2])
            height1 = np.linalg.norm(ordered_corners[0] - ordered_corners[3])
            height2 = np.linalg.norm(ordered_corners[1] - ordered_corners[2])
            
            card_width = int(max(width1, width2))
            card_height = int(max(height1, height2))
            
            # Ensure minimum dimensions
            card_width = max(card_width, 100)
            card_height = max(card_height, 60)
            
            # Ensure reasonable aspect ratio
            aspect_ratio = card_width / card_height
            if aspect_ratio > 3.0:  # Too wide
                card_width = int(card_height * 2.5)
            elif aspect_ratio < 0.5:  # Too tall
                card_height = int(card_width * 0.6)
            
            # Define destination points for a rectangular card
            dst_points = np.array([
                [0, 0],
                [card_width, 0],
                [card_width, card_height],
                [0, card_height]
            ], dtype=np.float32)
            
            # Validate that we have valid points for transformation
            if cv2.contourArea(ordered_corners) < 100:  # Too small
                print("Contour too small for perspective correction")
                return None
                
            # Get perspective transform matrix
            matrix = cv2.getPerspectiveTransform(ordered_corners, dst_points)
            
            # Apply perspective correction
            corrected = cv2.warpPerspective(img, matrix, (card_width, card_height))
            
            # Validate the result
            if corrected.shape[0] < 50 or corrected.shape[1] < 50:
                print("Perspective correction resulted in too small image")
                return None
                
            print(f"Perspective correction successful: {card_width}x{card_height}")
            return corrected
            
        except Exception as e:
            print(f"Perspective correction error: {e}")
            # Return a simple crop as fallback
            try:
                # Get bounding rectangle as fallback
                x, y, w, h = cv2.boundingRect(corners.astype(np.int32))
                # Add some padding and ensure within image bounds
                padding = 10
                x = max(0, x - padding)
                y = max(0, y - padding)
                w = min(img.shape[1] - x, w + 2*padding)
                h = min(img.shape[0] - y, h + 2*padding)
                
                if w > 50 and h > 30:  # Ensure minimum size
                    fallback_crop = img[y:y+h, x:x+w]
                    print(f"Using fallback bounding rect crop: {w}x{h}")
                    return fallback_crop
            except:
                pass
                
            return None
    
    def _get_enhanced_versions_for_pyzbar(self, cv_img):
        """Create multiple enhanced versions of the image optimized for pyzbar detection"""
        try:
            # Convert to grayscale for processing
            if len(cv_img.shape) == 3:
                gray = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY)
            else:
                gray = cv_img.copy()
            
            enhanced_versions = []
            
            # Version 1: High contrast adaptive threshold
            adaptive_thresh = cv2.adaptiveThreshold(
                gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
            )
            enhanced_versions.append(("Adaptive_Threshold", Image.fromarray(adaptive_thresh)))
            
            # Version 2: Inverted adaptive threshold (for white-on-black barcodes)
            inverted = cv2.bitwise_not(adaptive_thresh)
            enhanced_versions.append(("Inverted_Threshold", Image.fromarray(inverted)))
            
            # Version 3: CLAHE enhanced
            clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
            clahe_enhanced = clahe.apply(gray)
            enhanced_versions.append(("CLAHE_Enhanced", Image.fromarray(clahe_enhanced)))
            
            # Version 4: Gaussian blur + sharpening
            blurred = cv2.GaussianBlur(gray, (3, 3), 0)
            gaussian = cv2.GaussianBlur(blurred, (0, 0), 2.0)
            sharpened = cv2.addWeighted(blurred, 1.5, gaussian, -0.5, 0)
            enhanced_versions.append(("Sharpened", Image.fromarray(sharpened)))
            
            # Version 5: Morphological operations for barcode enhancement
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 1))
            morph_enhanced = cv2.morphologyEx(gray, cv2.MORPH_CLOSE, kernel)
            enhanced_versions.append(("Morphological", Image.fromarray(morph_enhanced)))
            
            # Version 6: Otsu thresholding
            _, otsu_thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
            enhanced_versions.append(("Otsu_Threshold", Image.fromarray(otsu_thresh)))
            
            print(f"Created {len(enhanced_versions)} enhanced versions for pyzbar")
            return enhanced_versions
            
        except Exception as e:
            print(f"Failed to create enhanced versions: {e}")
            return []

    def _enhance_image_for_barcode(self, cv_img):
        """Enhance image quality for better barcode detection with multiple strategies"""
        try:
            # Convert to grayscale for processing
            if len(cv_img.shape) == 3:
                gray = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY)
            else:
                gray = cv_img.copy()
            
            print(f"Enhancing image for barcode detection, size: {gray.shape[1]}x{gray.shape[0]}")
            
            # Strategy 1: Adaptive histogram equalization
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            enhanced = clahe.apply(gray)
            
            # Strategy 2: Gaussian blur to reduce noise before sharpening
            blurred = cv2.GaussianBlur(enhanced, (3, 3), 0)
            
            # Strategy 3: Unsharp masking for better edge definition
            gaussian = cv2.GaussianBlur(blurred, (0, 0), 2.0)
            unsharp_mask = cv2.addWeighted(blurred, 1.5, gaussian, -0.5, 0)
            
            # Strategy 4: Morphological operations to clean up
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 2))
            cleaned = cv2.morphologyEx(unsharp_mask, cv2.MORPH_CLOSE, kernel)
            
            # Strategy 5: Adaptive thresholding for high contrast
            # This creates a binary image that's often better for barcode detection
            adaptive_thresh = cv2.adaptiveThreshold(
                cleaned, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
            )
            
            # Strategy 6: Create multiple enhanced versions
            enhanced_versions = []
            
            # Version 1: Original enhanced
            enhanced_versions.append(cleaned)
            
            # Version 2: High contrast binary
            enhanced_versions.append(adaptive_thresh)
            
            # Version 3: Inverted (for white-on-black barcodes)
            inverted = cv2.bitwise_not(adaptive_thresh)
            enhanced_versions.append(inverted)
            
            # Version 4: Dilated version (to connect broken lines)
            dilate_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 1))
            dilated = cv2.dilate(adaptive_thresh, dilate_kernel, iterations=1)
            enhanced_versions.append(dilated)
            
            # Return the best version (we'll try all in barcode detection)
            # For now, return the adaptive threshold version as it's often best for barcodes
            best_enhanced = adaptive_thresh
            
            # Convert back to BGR for consistency with the rest of the pipeline
            if len(cv_img.shape) == 3:
                enhanced_bgr = cv2.cvtColor(best_enhanced, cv2.COLOR_GRAY2BGR)
                print("Enhanced image converted to BGR format")
                return enhanced_bgr
            else:
                print("Enhanced image kept in grayscale format")
                return best_enhanced
                
        except Exception as e:
            print(f"Image enhancement error: {e}")
            return cv_img

    def post(self, request):
        """
        Enhanced barcode verification with comprehensive error handling and logging
        """
        operation_id = f"barcode_verify_{request.user.id}_{hash(str(request.FILES.get('image', '')))}"
        logger.info(f"[{operation_id}] Starting barcode verification for user {request.user.username}")
        
        try:
            # 1) Basic input validation with detailed logging
            uploaded = request.FILES.get('image')
            if not uploaded:
                logger.warning(f"[{operation_id}] No image file provided")
                return Response({
                    'success': False,
                    'student_data': None,
                    'error': 'Image file is required.',
                    'error_code': 'NO_IMAGE_FILE'
                }, status=status.HTTP_400_BAD_REQUEST)

            # Log file details for debugging
            file_size = getattr(uploaded, 'size', 0)
            content_type = getattr(uploaded, 'content_type', '') or ''
            logger.info(f"[{operation_id}] Image file details: size={file_size}, type={content_type}, name={uploaded.name}")

            # Optional: size limit ~5MB
            if file_size and file_size > 5 * 1024 * 1024:
                logger.warning(f"[{operation_id}] Image too large: {file_size} bytes")
                return Response({
                    'success': False,
                    'student_data': None,
                    'error': 'Image too large. Max size is 5MB.',
                    'error_code': 'IMAGE_TOO_LARGE'
                }, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)

            # Optional: basic content-type check
            if content_type and not content_type.startswith('image/'):
                logger.warning(f"[{operation_id}] Invalid content type: {content_type}")
                return Response({
                    'success': False,
                    'student_data': None,
                    'error': 'Invalid file type. Please upload an image.',
                    'error_code': 'INVALID_FILE_TYPE'
                }, status=status.HTTP_400_BAD_REQUEST)

            # 2) Open image safely with Pillow with error handling
            try:
                image = Image.open(uploaded)
                image = image.convert('RGB')  # normalize
                logger.info(f"[{operation_id}] Image opened successfully: {image.size}")
            except Exception as e:
                logger.error(f"[{operation_id}] Failed to open image: {e}")
                return Response({
                    'success': False,
                    'student_data': None,
                    'error': 'Invalid or corrupted image file.',
                    'error_code': 'IMAGE_OPEN_FAILED'
                }, status=status.HTTP_400_BAD_REQUEST)

            # Simple 1D barcode detection (temporary minimal implementation)
            try:
                results = pyzbar.decode(image)
                one_d_types = {'CODE128','CODE39','EAN13','EAN8','UPCA','UPCE','ITF','I25','CODE93','CODABAR'}
                for res in results:
                    t = getattr(res, 'type', '')
                    data_bytes = getattr(res, 'data', b'')
                    if t in one_d_types and data_bytes:
                        decoded_text = data_bytes.decode('utf-8', errors='ignore').strip()
                        # Remove a single leading zero if present
                        normalized_text = decoded_text[1:] if decoded_text.startswith('0') else decoded_text
                        # Lookup student by normalized ID
                        student = StudentProfile.objects.select_related('user', 'department').filter(student_id=normalized_text).first()
                        if student:
                            full_name = student.user.get_full_name() or student.user.username
                            dept_name = getattr(student.department, 'name', '')
                            dept_code = getattr(student.department, 'code', '')
                            print(f"[MATCH] Barcode -> Student ID matched: {normalized_text} | {full_name} | {dept_name} ({dept_code})")
                            return Response({
                                'success': True,
                                'message': {
                                    'title': 'Verification Successful',
                                    'description': f'Student ID {normalized_text} matched successfully.',
                                    'variant': 'success',  # for modern UI styling
                                    'icon': 'check-circle'
                                },
                                'barcode': {
                                    'type': t,
                                    'data': normalized_text
                                },
                                'student': {
                                    'student_id': student.student_id,
                                    'full_name': full_name,
                                    'email': student.user.email,
                                    'department': {
                                        'name': dept_name,
                                        'code': dept_code
                                    },
                                    'section': student.section,
                                    'batch': student.batch,
                                    'verification_status': student.verification_status
                                }
                            }, status=status.HTTP_200_OK)
                        else:
                            print(f"[NO MATCH] Barcode data '{normalized_text}' does not match any registered student ID")
                            return Response({
                                'success': False,
                                'message': {
                                    'title': 'No Matching Student Found',
                                    'description': f'No student is registered with ID {normalized_text}. Please verify the barcode and try again.',
                                    'variant': 'warning',  # for modern UI styling
                                    'icon': 'alert-circle'
                                },
                                'barcode': {
                                    'type': t,
                                    'data': normalized_text
                                }
                            }, status=status.HTTP_200_OK)
                # If no 1D barcode found, continue to other detection methods
                print("No 1D barcode detected, continuing to other detection methods")
            except Exception as e:
                print(f"Simple 1D barcode detection failed: {e}")
                print("Continuing to other barcode detection methods")

            # 3) Convert to OpenCV format and enhance image with comprehensive error handling
            decoded_raw = None
            barcode_type = None
            
            try:
                import numpy as np
                cv_img = np.array(image)
                # Convert RGB (Pillow) to BGR (OpenCV)
                cv_img = cv2.cvtColor(cv_img, cv2.COLOR_RGB2BGR)
                logger.info(f"[{operation_id}] Image converted to OpenCV format: {cv_img.shape}")
                
                # Auto-detect and crop ID card from image with error handling
                print(f"Original image size: {cv_img.shape[1]}x{cv_img.shape[0]}")
                try:
                    card_roi = self._detect_and_crop_card(cv_img)
                    if card_roi is not None:
                        cv_img = card_roi
                        logger.info(f"[{operation_id}] Auto-detected and cropped ID card to size: {cv_img.shape[1]}x{cv_img.shape[0]}")
                        print(f"Auto-detected and cropped ID card to size: {cv_img.shape[1]}x{cv_img.shape[0]}")
                    else:
                        logger.info(f"[{operation_id}] Card detection returned None, using full image")
                        print("Card detection returned None, using full image")
                except Exception as e:
                    logger.warning(f"[{operation_id}] Card detection failed, using full image: {e}")
                    print(f"Card detection failed, using full image: {e}")
                
                # Enhance image quality for better barcode detection with error handling
                try:
                    cv_img = self._enhance_image_for_barcode(cv_img)
                    logger.info(f"[{operation_id}] Image enhanced for barcode detection")
                    print("Image enhanced for barcode detection")
                except Exception as e:
                    logger.warning(f"[{operation_id}] Image enhancement failed: {e}")
                    print(f"Image enhancement failed: {e}")

                # 4) Try pyzbar for comprehensive barcode detection with enhanced error handling
                if not decoded_raw:
                    try:
                        logger.info(f"[{operation_id}] Starting pyzbar barcode detection")
                        print("=== PYZBAR BARCODE DETECTION ===")
                        print(f"Pyzbar version: {pyzbar.__version__ if hasattr(pyzbar, '__version__') else 'Unknown'}")
                        
                        # Convert to PIL Image for pyzbar with error handling
                        try:
                            cv_img_rgb = cv2.cvtColor(cv_img, cv2.COLOR_BGR2RGB)
                            pil_img = Image.fromarray(cv_img_rgb)
                            logger.info(f"[{operation_id}] Image converted to PIL format for pyzbar")
                        except Exception as e:
                            logger.error(f"[{operation_id}] Failed to convert image for pyzbar: {e}")
                            raise
                        
                        # Try pyzbar on multiple image versions for better detection
                        images_to_try = []
                        
                        # Original image
                        images_to_try.append(("Original", pil_img))
                        
                        # Enhanced versions from our enhancement method with error handling
                        try:
                            enhanced_versions = self._get_enhanced_versions_for_pyzbar(cv_img)
                            for name, enhanced_img in enhanced_versions:
                                images_to_try.append((name, enhanced_img))
                            logger.info(f"[{operation_id}] Created {len(enhanced_versions)} enhanced versions")
                        except Exception as e:
                            logger.warning(f"[{operation_id}] Failed to create enhanced versions: {e}")
                            print(f"Failed to create enhanced versions: {e}")
                        
                        # Add rotated versions for better detection with error handling
                        try:
                            for angle in [90, 180, 270]:
                                rotated = pil_img.rotate(angle, expand=True)
                                images_to_try.append((f"Rotated_{angle}deg", rotated))
                            logger.info(f"[{operation_id}] Created rotated versions")
                        except Exception as e:
                            logger.warning(f"[{operation_id}] Failed to create rotated versions: {e}")
                            print(f"Failed to create rotated versions: {e}")
                        
                        logger.info(f"[{operation_id}] Total images to try: {len(images_to_try)}")
                        print(f"Total images to try: {len(images_to_try)}")
                        
                        # Try decoding each version with comprehensive error handling
                        detection_results = []
                        for img_name, img_to_decode in images_to_try:
                            try:
                                logger.info(f"[{operation_id}] Trying pyzbar on {img_name} image")
                                print(f"Trying pyzbar on {img_name} image...")
                                
                                # Decode with error handling
                                try:
                                    barcodes = pyzbar.decode(img_to_decode)
                                except Exception as decode_error:
                                    logger.warning(f"[{operation_id}] Pyzbar decode failed for {img_name}: {decode_error}")
                                    print(f"Pyzbar decode failed for {img_name}: {decode_error}")
                                    continue
                                
                                if barcodes:
                                    logger.info(f"[{operation_id}] Found {len(barcodes)} barcode(s) in {img_name}")
                                    print(f"Found {len(barcodes)} barcode(s) in {img_name}:")
                                    
                                    for i, barcode in enumerate(barcodes):
                                        try:
                                            # Extract barcode data with error handling
                                            barcode_data = barcode.data.decode('utf-8') if barcode.data else ''
                                            barcode_type_pyzbar = barcode.type
                                            confidence = getattr(barcode, 'quality', 'N/A')
                                            
                                            logger.info(f"[{operation_id}] Barcode {i+1}: Type={barcode_type_pyzbar}, Data='{barcode_data}', Quality={confidence}")
                                            print(f"  Barcode {i+1}:")
                                            print(f"    Type: {barcode_type_pyzbar}")
                                            print(f"    Data: '{barcode_data}'")
                                            print(f"    Raw bytes: {barcode.data}")
                                            print(f"    Quality/Confidence: {confidence}")
                                            print(f"    Polygon points: {barcode.polygon}")
                                            
                                            # Store result for analysis
                                            if barcode_data.strip():
                                                detection_results.append({
                                                    'source': img_name,
                                                    'type': barcode_type_pyzbar,
                                                    'data': barcode_data.strip(),
                                                    'confidence': confidence,
                                                    'polygon': barcode.polygon
                                                })
                                            
                                            # Get the first valid barcode
                                            if barcode_data.strip() and not decoded_raw:
                                                decoded_raw = barcode_data.strip()
                                                barcode_type = f'PYZBAR_{barcode_type_pyzbar}'
                                                logger.info(f"[{operation_id}] Selected barcode: Type={barcode_type}, Data='{decoded_raw}'")
                                                print(f"*** SELECTED BARCODE: Type={barcode_type}, Data='{decoded_raw}' ***")
                                                break
                                        except Exception as barcode_error:
                                            logger.error(f"[{operation_id}] Error processing barcode {i+1} from {img_name}: {barcode_error}")
                                            print(f"Error processing barcode {i+1} from {img_name}: {barcode_error}")
                                            continue
                                    
                                    if decoded_raw:
                                        break  # Found a valid barcode, stop trying other images
                                else:
                                    print(f"No barcodes found in {img_name}")
                                    
                            except Exception as e:
                                logger.warning(f"[{operation_id}] Pyzbar failed on {img_name}: {e}")
                                print(f"Pyzbar failed on {img_name}: {e}")
                        
                        # Print summary of all detections with logging
                        if detection_results:
                            logger.info(f"[{operation_id}] Detection summary: Found {len(detection_results)} barcode(s)")
                            print(f"\n=== DETECTION SUMMARY: Found {len(detection_results)} barcode(s) ===")
                            for i, result in enumerate(detection_results):
                                logger.info(f"[{operation_id}] Result {i+1}: {result['type']} from {result['source']} - '{result['data']}'")
                                print(f"Result {i+1}: {result['type']} from {result['source']} - '{result['data']}'")
                        
                        if decoded_raw:
                            logger.info(f"[{operation_id}] Pyzbar success: {barcode_type} - '{decoded_raw}'")
                            print(f"=== PYZBAR SUCCESS: {barcode_type} - '{decoded_raw}' ===")
                        else:
                            logger.info(f"[{operation_id}] Pyzbar: No barcodes detected")
                            print("=== PYZBAR: No barcodes detected ===")
                            
                    except Exception as e:
                        logger.error(f"[{operation_id}] Pyzbar detection failed: {e}")
                        logger.error(f"[{operation_id}] Traceback: {traceback.format_exc()}")
                        print(f"Pyzbar detection failed: {e}")
                        print(f"Traceback: {traceback.format_exc()}")

                # 5) OpenCV barcode detection (QR and 1D barcodes) - fallback with enhanced error handling
                if not decoded_raw:
                    logger.info(f"[{operation_id}] Starting OpenCV barcode detection (fallback)")
                    print("=== OPENCV BARCODE DETECTION (FALLBACK) ===")
                    
                    # Try QR Code detection first with error handling
                    try:
                        logger.info(f"[{operation_id}] Trying OpenCV QR Code detection")
                        detector = cv2.QRCodeDetector()
                        data, points, _ = detector.detectAndDecode(cv_img)
                        if data:
                            decoded_raw = data.strip()
                            barcode_type = 'OPENCV_QR_CODE'
                            logger.info(f"[{operation_id}] OpenCV QR Code detected: Data='{decoded_raw}'")
                            print(f"OpenCV QR Code detected: Data='{decoded_raw}'")
                        else:
                            logger.info(f"[{operation_id}] No QR codes found with OpenCV")
                            print("No QR codes found with OpenCV")
                    except Exception as e:
                        logger.warning(f"[{operation_id}] OpenCV QR detection failed: {e}")
                        print(f"OpenCV QR detection failed: {e}")
                    
                    # Try 1D barcode detection if QR failed with enhanced error handling
                    if not decoded_raw:
                        try:
                            # Check OpenCV version for barcode detector availability
                            opencv_version = cv2.__version__
                            logger.info(f"[{operation_id}] OpenCV version: {opencv_version}")
                            print(f"OpenCV version: {opencv_version}")
                            
                            if hasattr(cv2, 'barcode') and hasattr(cv2.barcode, 'BarcodeDetector'):
                                logger.info(f"[{operation_id}] Using OpenCV barcode detector")
                                print("Using OpenCV barcode detector...")
                                
                                try:
                                    barcode_detector = cv2.barcode.BarcodeDetector()
                                    retval, decoded_info, decoded_type, points = barcode_detector.detectAndDecode(cv_img)
                                    
                                    if retval and decoded_info:
                                        logger.info(f"[{operation_id}] OpenCV barcode detector found {len(decoded_info)} barcode(s)")
                                        for i, (info, btype) in enumerate(zip(decoded_info, decoded_type)):
                                            if info:
                                                decoded_raw = info.strip()
                                                barcode_type = f'OPENCV_BARCODE_{btype}'
                                                print(f"OpenCV 1D Barcode {i+1} detected: Type={btype}, Data='{decoded_raw}'")
                                                break
                                        else:
                                            print("No 1D barcodes found with OpenCV barcode detector")
                                except Exception as inner_e:
                                    logger.error(f"[{operation_id}] OpenCV barcode detector failed: {inner_e}")
                                    print(f"OpenCV barcode detector failed: {inner_e}")
                            else:
                                print("OpenCV barcode detector not available in this version")
                                
                        except Exception as e:
                            print(f"OpenCV 1D barcode detection failed: {e}")
                
                # Additional fallback strategies for better accuracy
                if not decoded_raw:
                    logger.info(f"[{operation_id}] Starting additional detection strategies")
                    print("=== ADDITIONAL DETECTION STRATEGIES ===")
                    
                    # Try with different image preprocessing
                    try:
                        logger.info(f"[{operation_id}] Trying binary threshold strategy")
                        # Strategy 1: High contrast binary
                        gray = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY) if len(cv_img.shape) == 3 else cv_img
                        _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
                        
                        # Convert back to PIL for pyzbar
                        try:
                            binary_pil = Image.fromarray(binary)
                            barcodes = pyzbar.decode(binary_pil)
                            
                            if barcodes:
                                for barcode in barcodes:
                                    if barcode.data:
                                        decoded_raw = barcode.data.decode('utf-8').strip()
                                        barcode_type = f'PYZBAR_BINARY_{barcode.type}'
                                        logger.info(f"[{operation_id}] Binary threshold strategy success: {barcode_type} - '{decoded_raw}'")
                                        print(f"Binary threshold strategy success: {barcode_type} - '{decoded_raw}'")
                                        break
                            else:
                                logger.info(f"[{operation_id}] Binary threshold strategy: No barcodes found")
                                print("Binary threshold strategy: No barcodes found")
                        except Exception as e:
                            logger.error(f"[{operation_id}] Binary threshold pyzbar decode failed: {e}")
                            print(f"Binary threshold pyzbar decode failed: {e}")
                            
                    except Exception as e:
                        logger.error(f"[{operation_id}] Binary threshold strategy failed: {e}")
                        print(f"Binary threshold strategy failed: {e}")
                    
                    # Strategy 2: Edge detection enhancement
                    if not decoded_raw:
                        try:
                            logger.info(f"[{operation_id}] Trying edge detection strategy")
                            edges = cv2.Canny(gray, 50, 150)
                            
                            try:
                                edges_pil = Image.fromarray(edges)
                                barcodes = pyzbar.decode(edges_pil)
                                
                                if barcodes:
                                    for barcode in barcodes:
                                        if barcode.data:
                                            decoded_raw = barcode.data.decode('utf-8').strip()
                                            barcode_type = f'PYZBAR_EDGES_{barcode.type}'
                                            logger.info(f"[{operation_id}] Edge detection strategy success: {barcode_type} - '{decoded_raw}'")
                                            print(f"Edge detection strategy success: {barcode_type} - '{decoded_raw}'")
                                            break
                                else:
                                    logger.info(f"[{operation_id}] Edge detection strategy: No barcodes found")
                                    print("Edge detection strategy: No barcodes found")
                            except Exception as e:
                                logger.error(f"[{operation_id}] Edge detection pyzbar decode failed: {e}")
                                print(f"Edge detection pyzbar decode failed: {e}")
                                
                        except Exception as e:
                            logger.error(f"[{operation_id}] Edge detection strategy failed: {e}")
                            print(f"Edge detection strategy failed: {e}")
                # Final detection summary and error handling
                logger.info(f"[{operation_id}] Final detection summary")
                print("=== FINAL DETECTION SUMMARY ===")
                if decoded_raw:
                    logger.info(f"[{operation_id}] SUCCESS: Barcode detected using {barcode_type}")
                    print(f"SUCCESS: Barcode detected using {barcode_type}")
                    print(f"Final decoded data: '{decoded_raw}'")
                else:
                    logger.warning(f"[{operation_id}] FAILURE: No barcode could be detected with any method")
                    print("FAILURE: No barcode could be detected with any method")
                    print("Attempted methods:")
                    print("  1. Pyzbar with multiple enhanced image versions")
                    print("  2. Pyzbar with rotated images")
                    print("  3. OpenCV QR Code detector")
                    print("  4. OpenCV 1D Barcode detector (if available)")
                    print("  5. Binary threshold preprocessing + Pyzbar")
                    print("  6. Edge detection preprocessing + Pyzbar")
                    print("Recommendation: Check image quality, lighting, and barcode visibility")
            except Exception as e:
                logger.error(f"[{operation_id}] Barcode detection failed: {e}")
                logger.error(f"[{operation_id}] Traceback: {traceback.format_exc()}")
                print(f"Barcode detection failed: {e}")
                traceback.print_exc()
                decoded_raw = None
                
            # Process the barcode data if found
            if decoded_raw:
                logger.info(f"[{operation_id}] Processing barcode data: '{decoded_raw}' (Type: {barcode_type})")
                print(f"Processing barcode data: '{decoded_raw}' (Type: {barcode_type})")
                
                # Clean and validate the barcode data
                decoded_raw = decoded_raw.strip()
                if not decoded_raw:
                    logger.warning(f"[{operation_id}] Barcode detected but contains no readable data")
                    return Response({
                        'success': False,
                        'student_data': None,
                        'error': 'Barcode detected but contains no readable data.',
                        'error_code': 'EMPTY_BARCODE_DATA'
                    }, status=status.HTTP_400_BAD_REQUEST)
                
                # Extract student ID from barcode
                student_id_match = re.search(r'\b(\d{4,})\b', decoded_raw)
                if not student_id_match:
                    logger.warning(f"[{operation_id}] No valid student ID found in barcode data: '{decoded_raw}'")
                    return Response({
                        'success': False,
                        'student_data': None,
                        'error': f'No valid student ID found in barcode data: "{decoded_raw}"',
                        'error_code': 'INVALID_STUDENT_ID_FORMAT'
                    }, status=status.HTTP_400_BAD_REQUEST)
                
                student_id = student_id_match.group(1)
                logger.info(f"[{operation_id}] Extracted student ID: {student_id}")
                print(f"Extracted student ID: {student_id}")
                
                # Look up student profile
                try:
                    student_profile = StudentProfile.objects.get(student_id=student_id)
                    logger.info(f"[{operation_id}] Student found: {student_profile.name}")
                    return Response({
                        'success': True,
                        'student_data': {
                            'student_id': student_profile.student_id,
                            'name': student_profile.name,
                            'department': student_profile.department.name if student_profile.department else None,
                            'email': student_profile.email,
                            'phone': student_profile.phone,
                            'barcode_type': barcode_type,
                            'raw_barcode_data': decoded_raw
                        },
                        'error': None
                    })
                except StudentProfile.DoesNotExist:
                    logger.warning(f"[{operation_id}] No student found with ID: {student_id}")
                    return Response({
                        'success': False,
                        'student_data': None,
                        'error': f'No student found with ID: {student_id}',
                        'error_code': 'STUDENT_NOT_FOUND'
                    }, status=status.HTTP_404_NOT_FOUND)
            else:
                logger.warning(f"[{operation_id}] No barcode detected in the image")
                return Response({
                    'success': False,
                    'student_data': None,
                    'error': 'No barcode detected in the image. Please ensure the barcode is clearly visible and try again.',
                    'error_code': 'NO_BARCODE_DETECTED'
                })
                
        except Exception as e:
            logger.error(f"[{operation_id}] Unexpected error in barcode verification: {e}")
            logger.error(f"[{operation_id}] Traceback: {traceback.format_exc()}")
            return Response({
                'success': False,
                'student_data': None,
                'error': 'Failed to process the image.',
                'error_code': 'PROCESSING_ERROR'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class StudentIDVerificationStatusView(APIView):
    """Check student ID verification status"""
    permission_classes = [permissions.IsAuthenticated]
    
    def get(self, request):
        """Get current verification status for the authenticated student"""
        try:
            student_profile = request.user.student_profile
            
            return Response({
                'success': True,
                'is_verified': student_profile.id_verified,
                'verified_at': student_profile.id_verified_at,
                'student_info': {
                    'student_id': student_profile.student_id,
                    'full_name': student_profile.user.get_full_name(),
                    'department': student_profile.department.name
                }
            }, status=status.HTTP_200_OK)
            
        except StudentProfile.DoesNotExist:
            return Response({
                'success': False,
                'error': 'Student profile not found',
                'error_code': 'PROFILE_NOT_FOUND'
            }, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            logger.error(f"Error checking verification status: {e}")
            return Response({
                'success': False,
                'error': 'Failed to check verification status',
                'error_code': 'STATUS_CHECK_ERROR'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class EnhancedVerifyBarcodeView(APIView):
    """Enhanced barcode verification with database storage"""
    permission_classes = [permissions.IsAuthenticated]
    
    def post(self, request):
        """Verify barcode and store verification status"""
        operation_id = f"enhanced_verify_{request.user.id}_{hash(str(request.FILES.get('image', '')))}"
        logger.info(f"[{operation_id}] Starting enhanced barcode verification for user {request.user.username}")
        
        try:
            # Get student profile
            student_profile = request.user.student_profile
            
            # Check if already verified
            if student_profile.id_verified:
                logger.info(f"[{operation_id}] Student already verified")
                return Response({
                    'success': True,
                    'already_verified': True,
                    'message': {
                        'title': 'Already Verified',
                        'description': 'Your student ID has already been successfully verified.',
                        'variant': 'info',
                        'icon': 'check-circle'
                    },
                    'verification_info': {
                        'verified_at': student_profile.id_verified_at,
                        'student_id': student_profile.student_id,
                        'full_name': student_profile.user.get_full_name()
                    }
                }, status=status.HTTP_200_OK)
            
            # Get client info for audit trail
            client_ip = self._get_client_ip(request)
            user_agent = request.META.get('HTTP_USER_AGENT', '')
            
            # Proceed with existing barcode verification logic
            uploaded = request.FILES.get('image')
            if not uploaded:
                logger.warning(f"[{operation_id}] No image file provided")
                return Response({
                    'success': False,
                    'student_data': None,
                    'error': 'Image file is required.',
                    'error_code': 'NO_IMAGE_FILE'
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # Basic validation
            file_size = getattr(uploaded, 'size', 0)
            content_type = getattr(uploaded, 'content_type', '') or ''
            
            if file_size and file_size > 5 * 1024 * 1024:
                return Response({
                    'success': False,
                    'error': 'Image too large. Max size is 5MB.',
                    'error_code': 'IMAGE_TOO_LARGE'
                }, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
            
            # Process image
            try:
                image = Image.open(uploaded)
                image = image.convert('RGB')
                logger.info(f"[{operation_id}] Image opened successfully: {image.size}")
            except Exception as e:
                logger.error(f"[{operation_id}] Failed to open image: {e}")
                return Response({
                    'success': False,
                    'error': 'Invalid or corrupted image file.',
                    'error_code': 'IMAGE_OPEN_FAILED'
                }, status=status.HTTP_400_BAD_REQUEST)
            
            # Simple barcode detection
            try:
                results = pyzbar.decode(image)
                one_d_types = {'CODE128','CODE39','EAN13','EAN8','UPCA','UPCE','ITF','I25','CODE93','CODABAR'}
                
                for res in results:
                    t = getattr(res, 'type', '')
                    data_bytes = getattr(res, 'data', b'')
                    
                    if t in one_d_types and data_bytes:
                        decoded_text = data_bytes.decode('utf-8', errors='ignore').strip()
                        normalized_text = decoded_text[1:] if decoded_text.startswith('0') else decoded_text
                        
                        # Check if this matches the current user's student ID
                        if normalized_text == student_profile.student_id:
                            # Mark as verified in database
                            from django.utils import timezone
                            student_profile.id_verified = True
                            student_profile.id_verified_at = timezone.now()
                            student_profile.save()
                            
                            logger.info(f"[{operation_id}] Verification successful and stored")
                            
                            return Response({
                                'success': True,
                                'verified': True,
                                'message': {
                                    'title': 'Student ID Verified Successfully',
                                    'description': f'Your student ID {normalized_text} has been verified and recorded.',
                                    'variant': 'success',
                                    'icon': 'check-circle'
                                },
                                'barcode': {
                                    'type': t,
                                    'data': normalized_text
                                },
                                'student': {
                                    'student_id': student_profile.student_id,
                                    'full_name': student_profile.user.get_full_name(),
                                    'email': student_profile.user.email,
                                    'department': {
                                        'name': student_profile.department.name,
                                        'code': student_profile.department.code
                                    },
                                    'section': student_profile.section,
                                    'batch': student_profile.batch
                                }
                            }, status=status.HTTP_200_OK)
                        else:
                            logger.warning(f"[{operation_id}] ID mismatch: scanned={normalized_text}, user={student_profile.student_id}")
                            return Response({
                                'success': False,
                                'message': {
                                    'title': 'ID Mismatch',
                                    'description': f'The scanned ID ({normalized_text}) does not match your registered student ID ({student_profile.student_id}).',
                                    'variant': 'error',
                                    'icon': 'alert-circle'
                                },
                                'barcode': {
                                    'type': t,
                                    'data': normalized_text
                                }
                            }, status=status.HTTP_200_OK)
                
                # No barcode found
                return Response({
                    'success': False,
                    'message': {
                        'title': 'No Barcode Detected',
                        'description': 'No readable barcode was found in the image. Please ensure the barcode is clear and try again.',
                        'variant': 'warning',
                        'icon': 'alert-triangle'
                    }
                }, status=status.HTTP_200_OK)
                
            except Exception as e:
                logger.error(f"[{operation_id}] Barcode detection failed: {e}")
                return Response({
                    'success': False,
                    'error': 'Failed to process barcode',
                    'error_code': 'BARCODE_PROCESSING_ERROR'
                }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
                
        except StudentProfile.DoesNotExist:
            return Response({
                'success': False,
                'error': 'Student profile not found',
                'error_code': 'PROFILE_NOT_FOUND'
            }, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            logger.error(f"[{operation_id}] Unexpected error: {e}")
            return Response({
                'success': False,
                'error': 'Failed to process verification',
                'error_code': 'PROCESSING_ERROR'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    
    def _get_client_ip(self, request):
        """Get client IP address from request"""
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            ip = x_forwarded_for.split(',')[0]
        else:
            ip = request.META.get('REMOTE_ADDR')
        return ip
