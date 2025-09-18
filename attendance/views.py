from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import AttendanceSession, GeofenceEvent, GeofenceZone
from .serializers import (
    AttendanceSessionSerializer,
    GeofenceEventSerializer,
    GeofenceZoneSerializer,
)


class AuthenticatedModelViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated]


class GeofenceZoneViewSet(AuthenticatedModelViewSet):
    queryset = GeofenceZone.objects.filter(is_active=True).order_by("name")
    serializer_class = GeofenceZoneSerializer


class GeofenceEventViewSet(AuthenticatedModelViewSet):
    queryset = GeofenceEvent.objects.all().order_by("-timestamp")
    serializer_class = GeofenceEventSerializer

    @action(detail=False, methods=["post"], url_path="submit")
    def submit(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = serializer.save()

        # If event is ENTER, optionally open a session if not provided by mobile task
        if event.transition == GeofenceEvent.ENTER:
            # Check if there's already an open session
            existing_session = AttendanceSession.objects.filter(
                user=request.user,
                zone=event.zone,
                exit_time__isnull=True
            ).first()
            
            if not existing_session:
                # Create new session only if none exists
                AttendanceSession.objects.create(
                    user=request.user,
                    zone=event.zone,
                    enter_time=event.timestamp,
                    created_from_event=event,
                    is_automated=True
                )
        elif event.transition == GeofenceEvent.EXIT:
            # Close an open session if exists
            open_session = (
                AttendanceSession.objects.filter(
                    user=request.user,
                    zone=event.zone,
                    exit_time__isnull=True,
                )
                .order_by("-enter_time")
                .first()
            )
            if open_session and not open_session.exit_time:
                open_session.exit_time = event.timestamp or timezone.now()
                open_session.closed_by_event = event
                open_session.save(update_fields=["exit_time", "closed_by_event", "updated_at"])

        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AttendanceSessionViewSet(AuthenticatedModelViewSet):
    queryset = AttendanceSession.objects.all().order_by("-enter_time")
    serializer_class = AttendanceSessionSerializer

    def get_queryset(self):
        """Filter sessions to only show the authenticated user's sessions"""
        return AttendanceSession.objects.filter(user=self.request.user).order_by("-enter_time")

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)