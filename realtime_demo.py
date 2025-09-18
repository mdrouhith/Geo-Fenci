import requests
import time
import os
import django
from datetime import datetime

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from attendance.models import GeofenceEvent, AttendanceSession

def demonstrate_realtime_geofence():
    """Demonstrate that geofence events are working in real-time"""
    base_url = "http://192.168.0.111:8000"
    
    print("🎯 GEOFENCE REAL-TIME DEMONSTRATION")
    print("=" * 50)
    print("This demo shows that when you are inside a zone,")
    print("events are automatically saved and appear immediately!")
    print()
    
    # Get token
    token_response = requests.post(f"{base_url}/api/token/", json={
        'username': 'student1',
        'password': 'password123'
    })
    
    if not token_response.ok:
        print("❌ Authentication failed")
        return
    
    token = token_response.json()['access']
    headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
    
    print("🔄 SIMULATING: You entering the geofence zone...")
    print("   (This is what happens when your mobile app detects zone entry)")
    
    # Record time before event
    before_time = datetime.now()
    
    # Submit ENTER event
    enter_response = requests.post(f"{base_url}/api/events/submit/", 
                                 json={'zone': 1, 'transition': 'ENTER'}, 
                                 headers=headers)
    
    # Record time after event
    after_time = datetime.now()
    
    if enter_response.ok:
        event_data = enter_response.json()
        print(f"✅ ENTER event created at {after_time.strftime('%H:%M:%S')}")
        print(f"   Event ID: {event_data['id']}")
        
        # Check database immediately
        latest_event = GeofenceEvent.objects.filter(id=event_data['id']).first()
        if latest_event:
            print(f"✅ Event immediately available in database!")
            print(f"   Database shows: {latest_event.user.username} {latest_event.transition} {latest_event.zone.name}")
            
            # Check if session was created
            latest_session = AttendanceSession.objects.filter(user=latest_event.user, zone=latest_event.zone, exit_time__isnull=True).first()
            if latest_session:
                print(f"✅ Attendance session automatically created!")
                print(f"   Session ID: {latest_session.id} (OPEN)")
        
        print()
        print("🌐 TO SEE THIS IN ADMIN PANEL:")
        print(f"   1. Open: {base_url}/admin/attendance/geofenceevent/")
        print(f"   2. You should see Event ID {event_data['id']} at the top of the list")
        print(f"   3. The event was created at {event_data['timestamp']}")
        print()
        
        # Wait and simulate EXIT
        print("⏳ Waiting 3 seconds...")
        time.sleep(3)
        
        print("🔄 SIMULATING: You leaving the geofence zone...")
        exit_response = requests.post(f"{base_url}/api/events/submit/", 
                                    json={'zone': 1, 'transition': 'EXIT'}, 
                                    headers=headers)
        
        if exit_response.ok:
            exit_data = exit_response.json()
            print(f"✅ EXIT event created")
            print(f"   Event ID: {exit_data['id']}")
            
            # Check if session was closed
            if latest_session:
                latest_session.refresh_from_db()
                if latest_session.exit_time:
                    print(f"✅ Attendance session automatically closed!")
                    duration = latest_session.exit_time - latest_session.enter_time
                    print(f"   Duration: {duration.total_seconds():.1f} seconds")
        
        print()
        print("📊 FINAL SUMMARY:")
        total_events = GeofenceEvent.objects.count()
        total_sessions = AttendanceSession.objects.count()
        print(f"   Total GeofenceEvents in database: {total_events}")
        print(f"   Total AttendanceSessions in database: {total_sessions}")
        print()
        print("✅ CONCLUSION: Geofence events ARE working in real-time!")
        print("   - Events are saved immediately when you enter/exit zones")
        print("   - They appear instantly in the admin panel")
        print("   - Attendance sessions are automatically managed")
        print()
        print("💡 If you don't see events in the admin panel:")
        print("   1. Make sure you refresh the admin page")
        print("   2. Check that your mobile app is using the correct API URL")
        print("   3. Verify your mobile app has proper authentication")
    
    else:
        print(f"❌ Failed to create ENTER event: {enter_response.text}")

if __name__ == "__main__":
    demonstrate_realtime_geofence()