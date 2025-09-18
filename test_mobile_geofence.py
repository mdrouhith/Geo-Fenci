import requests
import time
import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from attendance.models import GeofenceEvent, AttendanceSession

def test_mobile_geofence_simulation():
    """Simulate what happens when mobile app detects zone entry/exit"""
    base_url = "http://192.168.0.111:8000"
    
    print("🔍 Testing Mobile App Geofence Event Submission")
    print("=" * 60)
    
    # Get authentication token
    print("\n🔐 Getting authentication token...")
    try:
        token_response = requests.post(f"{base_url}/api/token/", json={
            'username': 'student1',
            'password': 'password123'
        }, timeout=5)
        
        if not token_response.ok:
            print(f"❌ Failed to get token: {token_response.status_code} {token_response.text}")
            return
        
        token = token_response.json()['access']
        headers = {
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json'
        }
        print("✅ Token obtained successfully")
        
    except requests.exceptions.RequestException as e:
        print(f"❌ Network error getting token: {e}")
        return
    
    # Check initial database state
    print("\n📊 Initial database state:")
    events_count = GeofenceEvent.objects.count()
    sessions_count = AttendanceSession.objects.count()
    print(f"   GeofenceEvents: {events_count}")
    print(f"   AttendanceSessions: {sessions_count}")
    
    # Test ENTER event (simulating mobile app detecting zone entry)
    print("\n🚪 Simulating ZONE ENTRY (mobile app inside zone)...")
    try:
        enter_payload = {
            'zone': 3,
            'transition': 'ENTER'
        }
        
        print(f"   Sending POST to: {base_url}/api/events/submit/")
        print(f"   Payload: {enter_payload}")
        print(f"   Headers: Authorization: Bearer {token[:20]}...")
        
        enter_response = requests.post(
            f"{base_url}/api/events/submit/", 
            json=enter_payload,
            headers=headers,
            timeout=10
        )
        
        print(f"   Response Status: {enter_response.status_code}")
        print(f"   Response Headers: {dict(enter_response.headers)}")
        
        if enter_response.ok:
            event_data = enter_response.json()
            print(f"✅ ENTER event created successfully!")
            print(f"   Event ID: {event_data.get('id')}")
            print(f"   Timestamp: {event_data.get('timestamp')}")
            print(f"   User: {event_data.get('user')}")
            print(f"   Zone: {event_data.get('zone')}")
        else:
            print(f"❌ ENTER event failed!")
            print(f"   Response: {enter_response.text}")
            return
            
    except requests.exceptions.RequestException as e:
        print(f"❌ Network error submitting ENTER event: {e}")
        return
    
    # Check database after ENTER
    print("\n📊 Database state after ENTER:")
    events_count = GeofenceEvent.objects.count()
    sessions_count = AttendanceSession.objects.count()
    print(f"   GeofenceEvents: {events_count}")
    print(f"   AttendanceSessions: {sessions_count}")
    
    if events_count > 0:
        latest_event = GeofenceEvent.objects.order_by('-timestamp').first()
        print(f"   Latest Event: ID {latest_event.id} - {latest_event.user.username} {latest_event.transition} {latest_event.zone.name}")
    
    if sessions_count > 0:
        latest_session = AttendanceSession.objects.order_by('-created_at').first()
        status = "OPEN" if not latest_session.exit_time else "CLOSED"
        print(f"   Latest Session: ID {latest_session.id} - {latest_session.user.username} in {latest_session.zone.name} ({status})")
    
    # Wait a moment
    print("\n⏳ Waiting 2 seconds before EXIT...")
    time.sleep(2)
    
    # Test EXIT event (simulating mobile app detecting zone exit)
    print("\n🚪 Simulating ZONE EXIT (mobile app leaving zone)...")
    try:
        exit_payload = {
            'zone': 3,
            'transition': 'EXIT'
        }
        
        exit_response = requests.post(
            f"{base_url}/api/events/submit/", 
            json=exit_payload,
            headers=headers,
            timeout=10
        )
        
        print(f"   Response Status: {exit_response.status_code}")
        
        if exit_response.ok:
            event_data = exit_response.json()
            print(f"✅ EXIT event created successfully!")
            print(f"   Event ID: {event_data.get('id')}")
            print(f"   Timestamp: {event_data.get('timestamp')}")
        else:
            print(f"❌ EXIT event failed!")
            print(f"   Response: {exit_response.text}")
            
    except requests.exceptions.RequestException as e:
        print(f"❌ Network error submitting EXIT event: {e}")
        return
    
    # Final database state
    print("\n📊 Final database state:")
    events_count = GeofenceEvent.objects.count()
    sessions_count = AttendanceSession.objects.count()
    print(f"   GeofenceEvents: {events_count}")
    print(f"   AttendanceSessions: {sessions_count}")
    
    if events_count > 0:
        print("\n📋 All GeofenceEvents:")
        for event in GeofenceEvent.objects.order_by('-timestamp'):
            print(f"   ID {event.id}: {event.user.username} {event.transition} {event.zone.name} at {event.timestamp}")
    
    print("\n🎯 Summary:")
    if events_count >= 2:
        print("✅ Geofence events are being saved correctly!")
        print("✅ Events should appear immediately in the admin panel.")
        print(f"   Admin URL: {base_url}/admin/attendance/geofenceevent/")
    else:
        print("❌ Geofence events are not being saved properly.")
        print("   This explains why they don't appear in the admin panel.")

if __name__ == "__main__":
    test_mobile_geofence_simulation()