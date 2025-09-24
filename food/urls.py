from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import VendorViewSet, FoodItemViewSet, OrderViewSet, VendorDashboardViewSet

router = DefaultRouter()
router.register(r'vendors', VendorViewSet, basename='vendor')
router.register(r'items', FoodItemViewSet, basename='item')
router.register(r'orders', OrderViewSet, basename='order')

vendor_router = DefaultRouter()
vendor_router.register(r'dashboard', VendorDashboardViewSet, basename='vendor-dashboard')

urlpatterns = [
    path('', include(router.urls)),
    path('vendor/', include(vendor_router.urls)),
]