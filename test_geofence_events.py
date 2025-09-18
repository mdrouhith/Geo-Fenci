#!/usr/bin/env python
import os
import sys
import django
from django.conf import settings

# Add the project directory to Python path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.contrib.auth import get_user_model
from attendance.models import GeofenceZone, GeofenceEvent, AttendanceSession
from django.utils import timezone

User = get_user_model()

def test_geofence_events():
    print("Testing Geofence Events...")
    
    # Get or create a test user
    user, created = User.objects.get_or_create(
        username='testuser',
        defaults={'email': 'test@example.com'}
    )
    if created:
        user.set_password('testpass123')
        user.save()
        print(f"Created test user: {user.username}")
    else:
        print(f"Using existing user: {user.username}")
    
    # Get or create a test zone
    zone, created = GeofenceZone.objects.get_or_create(
        name='Test Zone',
        defaults={
            'latitude': 23.7749,
            'longitude': 90.4194,
            'radius_meters': 100,
            'is_active': True
        }
    )
    if created:
        print(f"Created test zone: {zone.name}")
    else:
        print(f"Using existing zone: {zone.name}")
    
    # Check existing events
    existing_events = GeofenceEvent.objects.filter(user=user, zone=zone).count()
    print(f"Existing events for user {user.username} in zone {zone.name}: {existing_events}")
    
    # Create a test ENTER event
    enter_event = GeofenceEvent.objects.create(
        user=user,
        zone=zone,
        transition=GeofenceEvent.ENTER,
        timestamp=timezone.now(),
        raw_latitude=23.7749,
        raw_longitude=90.4194
    )
    print(f"Created ENTER event: {enter_event}")
    
    # Create a test EXIT event
    exit_event = GeofenceEvent.objects.create(
        user=user,
        zone=zone,
        transition=GeofenceEvent.EXIT,
        timestamp=timezone.now(),
        raw_latitude=23.7749,
        raw_longitude=90.4194
    )
    print(f"Created EXIT event: {exit_event}")
    
    # Check total events now
    total_events = GeofenceEvent.objects.filter(user=user, zone=zone).count()
    print(f"Total events for user {user.username} in zone {zone.name}: {total_events}")
    
    # Check all geofence events in the system
    all_events = GeofenceEvent.objects.all().count()
    print(f"Total geofence events in system: {all_events}")
    
    # List recent events
    recent_events = GeofenceEvent.objects.all().order_by('-timestamp')[:5]
    print("\nRecent 5 events:")
    for event in recent_events:
        print(f"  - {event}")
    
    # Check attendance sessions
    sessions = AttendanceSession.objects.filter(user=user, zone=zone).count()
    print(f"\nAttendance sessions for user {user.username} in zone {zone.name}: {sessions}")
    
    return True

if __name__ == '__main__':
    test_geofence_events()
    print("\nTest completed!")