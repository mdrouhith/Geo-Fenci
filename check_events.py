import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from attendance.models import GeofenceEvent, AttendanceSession

print("=== GeofenceEvent Analysis ===")
count = GeofenceEvent.objects.count()
print(f"Total GeofenceEvents: {count}")

if count > 0:
    print("\nRecent events:")
    for event in GeofenceEvent.objects.order_by('-timestamp')[:5]:
        print(f"  ID {event.id}: {event.user.username} {event.transition} {event.zone.name} at {event.timestamp}")
else:
    print("No GeofenceEvents found in database")

print("\n=== AttendanceSession Analysis ===")
session_count = AttendanceSession.objects.count()
print(f"Total AttendanceSessions: {session_count}")

if session_count > 0:
    print("\nRecent sessions:")
    for session in AttendanceSession.objects.order_by('-created_at')[:5]:
        status = "OPEN" if not session.exit_time else "CLOSED"
        print(f"  ID {session.id}: {session.user.username} in {session.zone.name} - {status} (enter: {session.enter_time})")
else:
    print("No AttendanceSessions found in database")