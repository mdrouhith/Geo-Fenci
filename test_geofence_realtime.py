import requests
import time
import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from attendance.models import GeofenceEvent, AttendanceSession

def check_database_events():
    """Check current state of database"""
    events = GeofenceEvent.objects.count()
    sessions = AttendanceSession.objects.count()
    print(f"📊 Database Status: {events} GeofenceEvents, {sessions} AttendanceSessions")
    
    if events > 0:
        latest_event = GeofenceEvent.objects.order_by('-timestamp').first()
        print(f"   Latest Event: ID {latest_event.id} - {latest_event.user.username} {latest_event.transition} {latest_event.zone.name}")
    
    if sessions > 0:
        latest_session = AttendanceSession.objects.order_by('-created_at').first()
        status = "OPEN" if not latest_session.exit_time else "CLOSED"
        print(f"   Latest Session: ID {latest_session.id} - {latest_session.user.username} in {latest_session.zone.name} ({status})")

def simulate_geofence_events():
    """Simulate mobile app geofence events"""
    base_url = "http://192.168.0.111:8000"
    
    # Get authentication token
    print("🔐 Getting authentication token...")
    token_response = requests.post(f"{base_url}/api/token/", json={
        'username': 'student1',
        'password': 'password123'
    })
    
    if not token_response.ok:
        print(f"❌ Failed to get token: {token_response.status_code} {token_response.text}")
        return
    
    token = token_response.json()['access']
    headers = {'Authorization': f'Bearer {token}'}
    print("✅ Token obtained successfully")
    
    print("\n🚀 Testing real-time geofence event submission...")
    
    # Test ENTER event
    print("\n1️⃣ Submitting ENTER event...")
    enter_response = requests.post(f"{base_url}/api/events/submit/", 
                                 json={'zone': 1, 'transition': 'ENTER'}, 
                                 headers=headers)
    
    if enter_response.ok:
        event_data = enter_response.json()
        print(f"✅ ENTER event created: ID {event_data['id']} at {event_data['timestamp']}")
    else:
        print(f"❌ ENTER event failed: {enter_response.status_code} {enter_response.text}")
    
    # Check database immediately
    print("\n📊 Checking database after ENTER...")
    check_database_events()
    
    # Wait a bit
    print("\n⏳ Waiting 3 seconds...")
    time.sleep(3)
    
    # Test EXIT event
    print("\n2️⃣ Submitting EXIT event...")
    exit_response = requests.post(f"{base_url}/api/events/submit/", 
                                json={'zone': 1, 'transition': 'EXIT'}, 
                                headers=headers)
    
    if exit_response.ok:
        event_data = exit_response.json()
        print(f"✅ EXIT event created: ID {event_data['id']} at {event_data['timestamp']}")
    else:
        print(f"❌ EXIT event failed: {exit_response.status_code} {exit_response.text}")
    
    # Check final database state
    print("\n📊 Final database state after EXIT...")
    check_database_events()

if __name__ == "__main__":
    print("🔍 Real-time Geofence Event Testing")
    print("=" * 50)
    
    print("\n📊 Initial database state:")
    check_database_events()
    
    print("\n🧪 Simulating geofence events...")
    simulate_geofence_events()
    
    print("\n✅ Test completed! Check the Django admin panel to see real-time updates.")
    print("   Admin URL: http://192.168.0.111:8000/admin/attendance/geofenceevent/")