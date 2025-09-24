"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

from django.contrib import admin
from django.urls import path, include
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
# from rest_framework import routers  # not used
from students import urls as student_urls
from students.views import VerifyBarcodeView, StudentIDVerificationStatusView, EnhancedVerifyBarcodeView
from attendance import urls as attendance_urls
# Try to include optional apps only if available
try:
    from events import urls as events_urls
    HAS_EVENTS = True
except Exception:
    HAS_EVENTS = False

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/', include(student_urls)),
    path('api/attendance/', include(attendance_urls)),
    path('api/food/', include('food.urls')),  # food app endpoints
    # Student ID barcode verification endpoints
    path('api/verify-barcode/', VerifyBarcodeView.as_view(), name='verify-barcode'),
    path('api/verification-status/', StudentIDVerificationStatusView.as_view(), name='verification-status'),
    path('api/enhanced-verify-barcode/', EnhancedVerifyBarcodeView.as_view(), name='enhanced-verify-barcode'),
]
# Conditionally include events routes if the app exists
if HAS_EVENTS:
    urlpatterns += [path('events/submit/', include(events_urls))]
