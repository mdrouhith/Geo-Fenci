from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import AttendanceSession, GeofenceEvent, GeofenceZone

User = get_user_model()


class GeofenceZoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = GeofenceZone
        fields = [
            "id",
            "name",
            "latitude",
            "longitude",
            "radius_meters",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class GeofenceEventSerializer(serializers.ModelSerializer):
    user = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = GeofenceEvent
        fields = [
            "id",
            "user",
            "zone",
            "transition",
            "timestamp",
            "raw_latitude",
            "raw_longitude",
        ]
        read_only_fields = ["id", "timestamp", "user"]

    def create(self, validated_data):
        request = self.context.get("request")
        if request and request.user and request.user.is_authenticated:
            validated_data["user"] = request.user
        return super().create(validated_data)


class AttendanceSessionSerializer(serializers.ModelSerializer):
    user = serializers.PrimaryKeyRelatedField(read_only=True)
    duration = serializers.ReadOnlyField()
    duration_seconds = serializers.ReadOnlyField()

    class Meta:
        model = AttendanceSession
        fields = [
            "id",
            "user",
            "zone",
            "enter_time",
            "exit_time",
            "is_automated",
            "created_at",
            "updated_at",
            "duration",
            "duration_seconds",
            "created_from_event",
            "closed_by_event",
        ]
        read_only_fields = [
            "id",
            "user",
            "created_at",
            "updated_at",
            "duration",
            "duration_seconds",
            "created_from_event",
            "closed_by_event",
        ]

    def create(self, validated_data):
        request = self.context.get("request")
        if request and request.user and request.user.is_authenticated:
            validated_data["user"] = request.user
        return super().create(validated_data)