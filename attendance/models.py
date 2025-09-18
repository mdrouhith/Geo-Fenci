from django.conf import settings
from django.db import models
from django.utils import timezone


class GeofenceZone(models.Model):
    name = models.CharField(max_length=100, unique=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    radius_meters = models.PositiveIntegerField(default=100)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return self.name


class GeofenceEvent(models.Model):
    ENTER = "ENTER"
    EXIT = "EXIT"
    TRANSITION_CHOICES = [
        (ENTER, "Enter"),
        (EXIT, "Exit"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="geofence_events",
    )
    zone = models.ForeignKey(
        GeofenceZone,
        on_delete=models.CASCADE,
        related_name="events",
    )
    transition = models.CharField(max_length=5, choices=TRANSITION_CHOICES)
    timestamp = models.DateTimeField(default=timezone.now)
    raw_latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    raw_longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    def __str__(self) -> str:
        ts = self.timestamp.strftime("%Y-%m-%d %H:%M:%S") if self.timestamp else "-"
        return f"{self.user} {self.transition} {self.zone} @ {ts}"


class AttendanceSession(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="attendance_sessions",
    )
    zone = models.ForeignKey(
        GeofenceZone,
        on_delete=models.CASCADE,
        related_name="sessions",
    )
    enter_time = models.DateTimeField()
    exit_time = models.DateTimeField(null=True, blank=True)

    created_from_event = models.ForeignKey(
        GeofenceEvent,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_sessions",
    )
    closed_by_event = models.ForeignKey(
        GeofenceEvent,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="closed_sessions",
    )

    # Added in a later migration
    is_automated = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def duration_seconds(self) -> int:
        end = self.exit_time or timezone.now()
        try:
            return int((end - self.enter_time).total_seconds())
        except Exception:
            return 0

    @property
    def duration(self) -> str:
        seconds = max(self.duration_seconds, 0)
        h, rem = divmod(seconds, 3600)
        m, s = divmod(rem, 60)
        if h:
            return f"{h}h {m}m {s}s"
        if m:
            return f"{m}m {s}s"
        return f"{s}s"

    def __str__(self) -> str:
        return f"{self.user} in {self.zone} @ {self.enter_time:%Y-%m-%d %H:%M}"