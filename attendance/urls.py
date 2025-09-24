from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r'zones', views.GeofenceZoneViewSet)
router.register(r'events', views.GeofenceEventViewSet)
router.register(r'sessions', views.AttendanceSessionViewSet)

urlpatterns = [
    path('', include(router.urls)),
]