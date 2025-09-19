from django.urls import path
from . import views

app_name = 'students'

urlpatterns = [
    # Public endpoints
    path('departments/', views.DepartmentListView.as_view(), name='departments'),
    path('register/', views.StudentRegistrationView.as_view(), name='register'),
    path('login/', views.StudentLoginView.as_view(), name='login'),
    path('logout/', views.logout_view, name='logout'),
    
    # Password reset
    path('password-reset/', views.PasswordResetRequestView.as_view(), name='password_reset'),
    path('password-reset-confirm/<str:uidb64>/<str:token>/', 
         views.PasswordResetConfirmView.as_view(), name='password_reset_confirm'),
    
    # Protected endpoints
    path('profile/', views.StudentProfileView.as_view(), name='profile'),
    path('dashboard/', views.dashboard_data, name='dashboard'),
    path('change-password/', views.change_password, name='change_password'),
]