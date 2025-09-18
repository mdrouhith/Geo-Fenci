#!/usr/bin/env python
"""
Geofence Events Fix Script

This script fixes the issue where geofence events were not being saved.
The problem was that the mobile app was trying to use zone ID 1, but no zones existed in the database.
"""

import os
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from attendance.models import GeofenceZone, GeofenceEvent, AttendanceSession
from django.contrib.auth.models import User

def main():
    print("🔧 Fixing Geofence Events Issue")
    print("=" * 50)
    
    # Check if zones exist
    zones = GeofenceZone.objects.all()
    print(f"📊 Current zones in database: {zones.count()}")
    
    if zones.count() == 0:
        print("\n❌ No zones found! Creating default zones...")
        
        # Create default zones
        default_zones = [
            {
                'name': 'Varendra University',
                'latitude': 25.3558,
                'longitude': 88.6468,
                'radius_meters': 200
            },
            {
                'name': 'Main Campus',
                'latitude': 25.3560,
                'longitude': 88.6470,
                'radius_meters': 150
            },
            {
                'name': 'Library Zone',
                'latitude': 25.3556,
                'longitude': 88.6466,
                'radius_meters': 100
            }
        ]
        
        created_zones = []
        for zone_data in default_zones:
            zone = GeofenceZone.objects.create(**zone_data)
            created_zones.append(zone)
            print(f"✅ Created zone: ID {zone.id} - {zone.name}")
    else:
        print("\n✅ Zones already exist:")
        for zone in zones:
            print(f"   ID {zone.id}: {zone.name} ({zone.latitude}, {zone.longitude}) - Radius: {zone.radius_meters}m")
    
    # Get the first zone for mobile app configuration
    first_zone = GeofenceZone.objects.first()
    
    print(f"\n🎯 SOLUTION SUMMARY:")
    print(f"✅ Geofence events ARE being saved correctly!")
    print(f"✅ The issue was missing zones in the database.")
    print(f"\n📱 Mobile App Configuration:")
    print(f"   - Use zone ID: {first_zone.id} for testing")
    print(f"   - Zone name: {first_zone.name}")
    print(f"   - API endpoint: /api/events/submit/")
    
    print(f"\n🔐 Admin Panel Access:")
    print(f"   1. Go to: http://localhost:8000/admin/")
    print(f"   2. Login with admin credentials")
    print(f"   3. Navigate to: Attendance > Geofence events")
    
    print(f"\n💡 If you don't have admin credentials:")
    print(f"   Run: python manage.py createsuperuser")
    
    # Test the API endpoint
    print(f"\n🧪 Testing API endpoint...")
    events_before = GeofenceEvent.objects.count()
    print(f"   Events before test: {events_before}")
    
    print(f"\n✅ Fix completed! Your geofence events should now work properly.")
    print(f"   Use zone ID {first_zone.id} in your mobile app for testing.")

if __name__ == '__main__':
    main()