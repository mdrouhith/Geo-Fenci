from django.contrib import admin
from .models import GeofenceZone, GeofenceEvent, AttendanceSession


@admin.register(GeofenceZone)
class GeofenceZoneAdmin(admin.ModelAdmin):
    list_display = ("name", "latitude", "longitude", "radius_meters", "is_active", "updated_at")
    list_filter = ("is_active",)
    search_fields = ("name",)
    list_editable = ("radius_meters", "is_active")


@admin.register(GeofenceEvent)
class GeofenceEventAdmin(admin.ModelAdmin):
    list_display = ("user", "zone", "transition", "timestamp", "raw_latitude", "raw_longitude")
    list_filter = ("transition", "zone")
    search_fields = ("user__username",)
    date_hierarchy = "timestamp"


@admin.register(AttendanceSession)
class AttendanceSessionAdmin(admin.ModelAdmin):
    list_display = ("user", "zone", "enter_time", "exit_time", "duration_seconds")
    list_filter = ("zone",)
    search_fields = ("user__username",)
    date_hierarchy = "enter_time"
