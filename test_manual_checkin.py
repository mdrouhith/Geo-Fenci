#!/usr/bin/env python
import os
import django
import requests
import json

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from attendance.models import GeofenceEvent, AttendanceSession, GeofenceZone
from django.contrib.auth.models import User

def test_manual_checkin_api():
    """Test the manual check-in process that the mobile app uses"""
    
    print("🧪 Testing Manual Check-in API Flow")
    print("=" * 50)
    
    # Get user 22311078
    try:
        user = User.objects.get(username='22311078')
        print(f"✅ Found user: {user.username}")
    except User.DoesNotExist:
        print("❌ User 22311078 not found")
        return
    
    # Get available zone
    zone = GeofenceZone.objects.filter(is_active=True).first()
    if not zone:
        print("❌ No active zones found")
        return
    print(f"✅ Using zone: {zone.name} (ID: {zone.id})")
    
    # Get authentication token
    login_response = requests.post('http://localhost:8000/api/token/', {
        'username': '22311078',
        'password': 'password123'  # Assuming default password
    })
    
    if login_response.status_code != 200:
        print(f"❌ Login failed: {login_response.text}")
        return
    
    token = login_response.json()['access']
    headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
    print("✅ Authentication successful")
    
    # Check initial state
    initial_events = GeofenceEvent.objects.count()
    initial_sessions = AttendanceSession.objects.count()
    print(f"📊 Initial state: {initial_events} events, {initial_sessions} sessions")
    
    print("\n🔄 TESTING MANUAL CHECK-IN FLOW...")
    
    # Step 1: Submit ENTER geofence event (what mobile app should do)
    print("1️⃣ Submitting ENTER geofence event...")
    event_payload = {
        'zone': zone.id,
        'transition': 'ENTER'
    }
    
    event_response = requests.post(
        'http://localhost:8000/api/events/submit/',
        json=event_payload,
        headers=headers
    )
    
    if event_response.status_code == 201:
        print(f"   ✅ ENTER event created: {event_response.json()}")
    else:
        print(f"   ❌ ENTER event failed: {event_response.status_code} - {event_response.text}")
    
    # Step 2: Create attendance session (what mobile app does)
    print("2️⃣ Creating attendance session...")
    session_payload = {
        'zone': zone.id,
        'enter_time': '2025-01-27T10:00:00Z',
        'is_automated': False
    }
    
    session_response = requests.post(
        'http://localhost:8000/api/attendance/sessions/',
        json=session_payload,
        headers=headers
    )
    
    if session_response.status_code == 201:
        session_data = session_response.json()
        session_id = session_data['id']
        print(f"   ✅ Session created: ID {session_id}")
    else:
        print(f"   ❌ Session creation failed: {session_response.status_code} - {session_response.text}")
        return
    
    # Check state after check-in
    events_after_checkin = GeofenceEvent.objects.count()
    sessions_after_checkin = AttendanceSession.objects.count()
    print(f"📊 After check-in: {events_after_checkin} events, {sessions_after_checkin} sessions")
    
    print("\n🔄 TESTING MANUAL CHECK-OUT FLOW...")
    
    # Step 3: Submit EXIT geofence event (what mobile app should do)
    print("3️⃣ Submitting EXIT geofence event...")
    exit_event_payload = {
        'zone': zone.id,
        'transition': 'EXIT'
    }
    
    exit_event_response = requests.post(
        'http://localhost:8000/api/events/submit/',
        json=exit_event_payload,
        headers=headers
    )
    
    if exit_event_response.status_code == 201:
        print(f"   ✅ EXIT event created: {exit_event_response.json()}")
    else:
        print(f"   ❌ EXIT event failed: {exit_event_response.status_code} - {exit_event_response.text}")
    
    # Step 4: Update attendance session (what mobile app does)
    print("4️⃣ Updating attendance session...")
    update_payload = {
        'exit_time': '2025-01-27T11:00:00Z'
    }
    
    update_response = requests.patch(
        f'http://localhost:8000/api/attendance/sessions/{session_id}/',
        json=update_payload,
        headers=headers
    )
    
    if update_response.status_code == 200:
        print(f"   ✅ Session updated: {update_response.json()}")
    else:
        print(f"   ❌ Session update failed: {update_response.status_code} - {update_response.text}")
    
    # Final state check
    final_events = GeofenceEvent.objects.count()
    final_sessions = AttendanceSession.objects.count()
    print(f"\n📊 Final state: {final_events} events, {final_sessions} sessions")
    
    print("\n" + "=" * 50)
    if final_events > initial_events:
        print("✅ SUCCESS: GeofenceEvents are being saved correctly!")
    else:
        print("❌ ISSUE: GeofenceEvents are NOT being saved!")
    
    if final_sessions > initial_sessions:
        print("✅ SUCCESS: AttendanceSessions are being saved correctly!")
    else:
        print("❌ ISSUE: AttendanceSessions are NOT being saved!")
    
    # Show recent events and sessions
    print("\n📋 Recent GeofenceEvents:")
    recent_events = GeofenceEvent.objects.order_by('-timestamp')[:3]
    for event in recent_events:
        print(f"   ID {event.id}: {event.user.username} {event.transition} {event.zone.name} at {event.timestamp}")
    
    print("\n📋 Recent AttendanceSessions:")
    recent_sessions = AttendanceSession.objects.order_by('-created_at')[:3]
    for session in recent_sessions:
        status = "OPEN" if not session.exit_time else "CLOSED"
        print(f"   ID {session.id}: {session.user.username} in {session.zone.name} ({status})")

if __name__ == "__main__":
    test_manual_checkin_api()