#!/usr/bin/env python
import os
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from attendance.models import GeofenceZone, GeofenceEvent, AttendanceSession
from django.contrib.auth.models import User

print("🔍 Checking Available Zones")
print("=" * 40)

# Check available zones
zones = GeofenceZone.objects.all()
print(f"📊 Total zones: {zones.count()}")

if zones.exists():
    print("\n📋 Available zones:")
    for zone in zones:
        print(f"   ID {zone.id}: {zone.name} ({zone.latitude}, {zone.longitude}) - Radius: {zone.radius_meters}m")
else:
    print("❌ No zones found! Creating a test zone...")
    # Create a test zone
    test_zone = GeofenceZone.objects.create(
        name="Test Zone",
        latitude=23.8103,
        longitude=90.4125,
        radius_meters=100
    )
    print(f"✅ Created test zone: ID {test_zone.id} - {test_zone.name}")

# Check users
users = User.objects.all()
print(f"\n👥 Total users: {users.count()}")
if users.exists():
    print("\n📋 Available users:")
    for user in users[:5]:
        print(f"   ID {user.id}: {user.username}")

print("\n" + "=" * 40)
print("💡 Use the correct zone ID when testing geofence events!")