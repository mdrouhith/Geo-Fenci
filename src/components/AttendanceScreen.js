import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  Platform,
  Switch,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons as Icon } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useFocusEffect } from '@react-navigation/native';
import api from '../config/api';
import { useAuth } from '../context/AuthContext';

const TASK_NAME = 'geofence-task';
const AUTO_TRACK_KEY = 'auto_tracking_enabled';

const AttendanceScreen = ({ navigation }) => {
  const { logout, userData: authUserData, isVerified, refreshVerificationStatus } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [token, setToken] = useState(null);
  const [userData, setUserData] = useState(null);
  const [zones, setZones] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [recentSessions, setRecentSessions] = useState([]);
  const [monitoring, setMonitoring] = useState(false);
  const [trackingMode, setTrackingMode] = useState('automatic');
  const [currentLocation, setCurrentLocation] = useState(null);
  const [locationPermission, setLocationPermission] = useState(false);
  const [checkingInZoneId, setCheckingInZoneId] = useState(null);
  const [checkingOutSessionId, setCheckingOutSessionId] = useState(null);
  const [currentAutoZone, setCurrentAutoZone] = useState(null);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'info' });
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'info', duration = 2500) => {
    if (!message) return;
    // Clear previous timer if any
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast({ visible: true, message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast((t) => ({ ...t, visible: false }));
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Refresh verification status when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      refreshVerificationStatus();
    }, [refreshVerificationStatus])
  );

  // Initialize data on mount
  useEffect(() => {
    if (isVerified) {
      initializeScreen();
    } else {
      // If not verified, ensure we stop loading so the gate UI can render
      setLoading(false);
    }
  }, [isVerified]);

  // React to tracking mode changes: ensure location + sessions refresh
  useEffect(() => {
    if (trackingMode === 'manual') {
      if (monitoring) {
        // If user switches to manual while auto is on, stop it
        stopAutomaticTracking();
      }
      // Always fetch a fresh one-off location and refresh sessions in manual mode
      getCurrentLocation();
      fetchActiveSessions();
      fetchRecentSessions();
    } else if (trackingMode === 'automatic') {
      // If switching to automatic and not currently monitoring, try to start
      if (!monitoring) {
        if (Platform.OS !== 'web') {
          startAutomaticTracking({ silent: true });
        } else {
          // On web, we can't run background tracking; at least grab one-off location
          getCurrentLocation();
        }
      }
    }
  }, [trackingMode]);

  // After disabling auto-tracking, grab a fresh one-off location and clear zone indicator
  useEffect(() => {
    if (!monitoring) {
      getCurrentLocation();
      setCurrentAutoZone(null);
    }
  }, [monitoring]);

  const initializeScreen = async () => {
    try {
      await loadUserData();
      await checkLocationPermission();
      await fetchZones();
      await fetchActiveSessions();
      await fetchRecentSessions();
      await getCurrentLocation();

      // Auto-resume automatic tracking if the user enabled it previously
      try {
        const autoFlag = await AsyncStorage.getItem(AUTO_TRACK_KEY);
        if (autoFlag === 'true' && !monitoring && Platform.OS !== 'web') {
          if (!locationPermission) {
            await requestLocationPermission();
          }
          await startAutomaticTracking({ silent: true });
        }
      } catch (e) {
        console.warn('Auto-tracking resume check failed:', e?.message || e);
      }
    } catch (error) {
      console.error('Error initializing attendance screen:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUserData = async () => {
    try {
      const accessToken = await AsyncStorage.getItem('access_token');
      const userDataString = await AsyncStorage.getItem('user_data');
      
      if (accessToken && userDataString) {
        setToken(accessToken);
        setUserData(JSON.parse(userDataString));
      } else {
        // If no auth data, logout to trigger AuthContext navigation
        await logout();
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const checkLocationPermission = async () => {
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      setLocationPermission(status === 'granted');
    } catch (error) {
      console.error('Error checking location permission:', error);
    }
  };

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const bgStatus = await Location.requestBackgroundPermissionsAsync();
        setLocationPermission(true);
        showToast('✅ Permissions granted. You can now use attendance tracking.', 'success');
        return true;
      } else {
        showToast('❌ Permission denied. Enable location in settings to use attendance.', 'error');
        return false;
      }
    } catch (error) {
      console.error('Error requesting location permission:', error);
      showToast('❌ Failed to request location permissions', 'error');
      return false;
    }
  };

  const fetchZones = async () => {
    try {
      if (!token) {
        return;
      }
      
      const response = await api.get('/api/attendance/zones/', {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setZones(response.data);
    } catch (error) {
      console.error('Error fetching zones:', error);
    }
  };

  const fetchActiveSessions = async () => {
    try {
      if (!token) return;
      
      const response = await api.get('/api/attendance/sessions/', {
        headers: { Authorization: `Bearer ${token}` },
        // Rely on client-side filtering to avoid backend filter inconsistencies
        // params: { exit_time__isnull: true }
      });
      
      const sessions = response.data?.results || response.data || [];
      const onlyActive = Array.isArray(sessions) ? sessions.filter(s => !s.exit_time) : [];
      setActiveSessions(onlyActive);
    } catch (error) {
      console.error('Error fetching active sessions:', error);
    }
  };

  const fetchRecentSessions = async () => {
    try {
      if (!token) return;
      
      const response = await api.get('/api/attendance/sessions/', {
        headers: { Authorization: `Bearer ${token}` },
        params: { limit: 10 }
      });
      
      setRecentSessions(response.data.results || response.data);
    } catch (error) {
      console.error('Error fetching recent sessions:', error);
    }
  };

  const getCurrentLocation = async () => {
    try {
      if (!locationPermission) return;
      
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      
      setCurrentLocation(location.coords);
    } catch (error) {
      console.error('Error getting current location:', error);
    }
  };

  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = lat1 * Math.PI/180;
    const φ2 = lat2 * Math.PI/180;
    const Δφ = (lat2-lat1) * Math.PI/180;
    const Δλ = (lon2-lon1) * Math.PI/180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c; // Distance in meters
  };

  // Auto-tracking refs and helpers
  const autoProcessingRef = useRef(false);
  const locationWatchRef = useRef(null);
  const lastKnownZoneRef = useRef(null); // null = out of any zone; number = zone id currently inside
  const zonesRefreshIntervalRef = useRef(null);

  const getNearestZoneInRange = (coords) => {
    if (!zones || zones.length === 0 || !coords) return null;
    let nearest = null;
    let minDist = Infinity;
    for (const z of zones) {
      const d = calculateDistance(
        coords.latitude,
        coords.longitude,
        parseFloat(z.latitude),
        parseFloat(z.longitude)
      );
      if (d <= Number(z.radius_meters) && d < minDist) {
        minDist = d;
        nearest = { zone: z, distance: d };
      }
    }
    return nearest; // { zone, distance } or null
  };

  const getActiveSessionsServer = async () => {
    if (!token) return [];
    try {
      const response = await api.get('/api/attendance/sessions/', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const sessions = response.data?.results || response.data || [];
      return Array.isArray(sessions) ? sessions.filter(s => !s.exit_time) : [];
    } catch (e) {
      console.error('Auto-tracking: failed to fetch active sessions:', e?.message || e);
      return [];
    }
  };

  const autoCheckIn = async (zoneId) => {
    try {
      await api.post(
        '/api/attendance/events/submit/',
        { zone: zoneId, transition: 'ENTER' },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      // Allow backend to create session then refresh lists
      await fetchActiveSessions();
      await fetchRecentSessions();
      console.log(`Auto-tracking: checked IN to zone ${zoneId}`);
    } catch (e) {
      console.error('Auto-tracking: check-in failed:', e?.response?.data || e?.message || e);
    }
  };

  const autoCheckOut = async (session) => {
    try {
      // Submit EXIT geofence event then close session
      await api.post(
        '/api/attendance/events/submit/',
        { zone: session.zone, transition: 'EXIT' },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await api.patch(
        `/api/attendance/sessions/${session.id}/`,
        { exit_time: new Date().toISOString() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      // Update local state quickly then refresh
      setActiveSessions(prev => prev.filter(s => s.id !== session.id));
      await fetchActiveSessions();
      await fetchRecentSessions();
      console.log(`Auto-tracking: checked OUT of session ${session.id} (zone ${session.zone})`);
    } catch (e) {
      console.error('Auto-tracking: check-out failed:', e?.response?.data || e?.message || e);
    }
  };

  const handleAutoLocationUpdate = async (coords) => {
    if (autoProcessingRef.current) return;
    autoProcessingRef.current = true;
    try {
      const nearest = getNearestZoneInRange(coords);
      const nearestZoneId = nearest?.zone?.id || null;

      // Update UI chip with current belief of zone
      setCurrentAutoZone(nearest ? { id: nearest.zone.id, name: nearest.zone.name, distance: nearest.distance } : null);

      // Fetch latest active sessions from server for authoritative decisions
      const active = await getActiveSessionsServer();

      // If inside a zone
      if (nearestZoneId) {
        const hasActiveHere = active.some(s => s.zone === nearestZoneId);
        if (!hasActiveHere) {
          // Close any sessions in other zones, then enter this zone
          for (const s of active) {
            if (s.zone !== nearestZoneId) {
              await autoCheckOut(s);
            }
          }
          await autoCheckIn(nearestZoneId);
        } else {
          // Already active in this zone; ensure there are no stray sessions elsewhere
          for (const s of active) {
            if (s.zone !== nearestZoneId) {
              await autoCheckOut(s);
            }
          }
        }
      } else {
        // Not in any zone: close all active sessions
        for (const s of active) {
          await autoCheckOut(s);
        }
      }

      lastKnownZoneRef.current = nearestZoneId;
    } catch (err) {
      console.error('Auto-tracking: handle location update error:', err?.message || err);
    } finally {
      autoProcessingRef.current = false;
    }
  };

  const startAutomaticTracking = async (opts = {}) => {
    try {
      if (!locationPermission) {
        const granted = await requestLocationPermission();
        if (!granted) return;
      }

      if (Platform.OS === 'web') {
        showToast('📱 Automatic tracking requires the mobile app.', 'warning');
        return;
      }

      if (!zones || zones.length === 0) {
        showToast('❌ No geofence zones available. Please try again later.', 'error');
        return;
      }

      // Start foreground location watcher for auto tracking
      if (locationWatchRef.current) {
        try { locationWatchRef.current.remove(); } catch (e) {}
        locationWatchRef.current = null;
      }

      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 5000, // ms
          distanceInterval: 5, // meters
        },
        (location) => {
          const coords = location?.coords;
          if (coords) {
            setCurrentLocation(coords);
            handleAutoLocationUpdate(coords);
          }
        }
      );

      locationWatchRef.current = subscription;
      setMonitoring(true);

      // Persist preference and set up periodic zone refresh to catch admin changes (e.g., radius updates)
      try { await AsyncStorage.setItem(AUTO_TRACK_KEY, 'true'); } catch (e) {}

      if (zonesRefreshIntervalRef.current) {
        try { clearInterval(zonesRefreshIntervalRef.current); } catch (e) {}
        zonesRefreshIntervalRef.current = null;
      }
      zonesRefreshIntervalRef.current = setInterval(async () => {
        try {
          await fetchZones();
          let coords = currentLocation;
          try {
            const latest = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            coords = latest?.coords || coords;
          } catch (e) {}
          if (coords) {
            setCurrentLocation(coords);
            await handleAutoLocationUpdate(coords);
          }
        } catch (e) {
          // swallow interval errors
        }
      }, 15000);

      // Immediate evaluation on start so we don't wait for movement
      try {
        const latest = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        const coords = latest?.coords;
        if (coords) {
          setCurrentLocation(coords);
          await handleAutoLocationUpdate(coords);
        }
      } catch (e) {}

      if (!opts?.silent) {
        showToast('✅ Automatic tracking started. Auto check-in/out is active.', 'success');
      }
    } catch (error) {
      console.error('Error starting automatic tracking:', error);
      showToast('❌ Failed to start automatic tracking. Please try again.', 'error');
    }
  };

  const stopAutomaticTracking = async () => {
    try {
      if (Platform.OS === 'web') return;

      if (locationWatchRef.current) {
        try { locationWatchRef.current.remove(); } catch (e) {}
        locationWatchRef.current = null;
      }
      autoProcessingRef.current = false;
      lastKnownZoneRef.current = null;

      if (zonesRefreshIntervalRef.current) {
        try { clearInterval(zonesRefreshIntervalRef.current); } catch (e) {}
        zonesRefreshIntervalRef.current = null;
      }

      setMonitoring(false);

      try { await AsyncStorage.setItem(AUTO_TRACK_KEY, 'false'); } catch (e) {}

      showToast('⏹️ Automatic tracking disabled.', 'info');
    } catch (error) {
      console.error('Error stopping automatic tracking:', error);
      showToast('❌ Error stopping tracking', 'error');
    }
  };

  const manualCheckIn = async (zoneId) => {
    try {
      if (!currentLocation) {
        showToast('❌ Location required to check in.', 'error');
        return;
      }

      const zone = zones.find(z => z.id === zoneId);
      if (!zone) {
        showToast('❌ Zone not found.', 'error');
        return;
      }

      const distance = calculateDistance(
        currentLocation.latitude,
        currentLocation.longitude,
        parseFloat(zone.latitude),
        parseFloat(zone.longitude)
      );

      if (distance > zone.radius_meters) {
        showToast(`📍 Too far away: ${Math.round(distance)}m from ${zone.name}. Get within ${zone.radius_meters}m.`, 'warning');
        return;
      }

      // mark in-flight state for this zone
      setCheckingInZoneId(zoneId);

      // Submit geofence event - backend will handle session creation
      await api.post(
        '/api/attendance/events/submit/',
        {
          zone: zoneId,
          transition: 'ENTER'
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      showToast(`✅ Checked in to ${zone.name} at ${new Date().toLocaleTimeString()}.`, 'success');

      // Add a small delay to ensure backend session creation completes
      setTimeout(async () => {
        await fetchActiveSessions();
        await fetchRecentSessions();
      }, 500);
    } catch (error) {
      console.error('Error during manual check-in:', error);
      showToast(error.response?.data?.detail || '❌ Check-in failed. Please try again.', 'error');
    } finally {
      setCheckingInZoneId(null);
    }
  };

  const manualCheckOut = async (sessionId) => {
    try {
      // mark in-flight state for this session
      setCheckingOutSessionId(sessionId);

      // Get session details to find the zone ID
      const sessionResponse = await api.get(
        `/api/attendance/sessions/${sessionId}/`,
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      
      const zoneId = sessionResponse.data.zone;

      // Submit EXIT geofence event first
      await api.post(
        '/api/attendance/events/submit/',
        {
          zone: zoneId,
          transition: 'EXIT'
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      // Update attendance session with exit time
      await api.patch(
        `/api/attendance/sessions/${sessionId}/`,
        {
          exit_time: new Date().toISOString()
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      showToast(`✅ Checked out at ${new Date().toLocaleTimeString()}.`, 'success');

      // Optimistically remove the session from activeSessions to immediately reflect closure
      setActiveSessions(prev => prev.filter(s => s.id !== sessionId));

      // Add a small delay to ensure backend update completes
      setTimeout(async () => {
        await fetchActiveSessions();
        await fetchRecentSessions();
      }, 500);
    } catch (error) {
      console.error('Error during manual check-out:', error);
      showToast('❌ Check-out failed. Please try again.', 'error');
    } finally {
      setCheckingOutSessionId(null);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await initializeScreen();
    setRefreshing(false);
  };

  const formatDuration = (enterTime, exitTime) => {
    const start = new Date(enterTime);
    const end = exitTime ? new Date(exitTime) : new Date();
    const diffMs = end - start;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    
    if (diffHours > 0) {
      return `${diffHours}h ${diffMinutes}m`;
    }
    return `${diffMinutes}m`;
  };

  // Verification gate UI
  if (!isVerified) {
    return (
      <ScrollView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Attendance Tracking</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.content}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Icon name="verified-user" size={24} color="#2E7D32" />
              <Text style={styles.cardTitle}>Verification Required</Text>
            </View>
            <Text style={{ color: '#666', marginBottom: 16 }}>
              Please verify your student ID to proceed.
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('IdVerification')}
              style={[styles.permissionButton, { backgroundColor: '#2E7D32' }]}
              activeOpacity={0.8}
            >
              <Icon name="verified" size={18} color="#fff" />
              <Text style={styles.permissionButtonText}>Verify Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="location-on" size={60} color="#2E7D32" />
        <Text style={styles.loadingText}>Loading Attendance...</Text>
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Attendance Tracking</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.content}>
        {/* Tracking Mode Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Icon name="settings" size={24} color="#2E7D32" />
            <Text style={styles.cardTitle}>Tracking Mode</Text>
          </View>
          
          <View style={styles.trackingModeContainer}>
            <TouchableOpacity
              style={[
                styles.trackingModeOption,
                trackingMode === 'automatic' && styles.trackingModeActive
              ]}
              onPress={() => setTrackingMode('automatic')}
            >
              <Icon 
                name="my-location" 
                size={20} 
                color={trackingMode === 'automatic' ? '#2E7D32' : '#666'} 
              />
              <Text style={[
                styles.trackingModeText,
                trackingMode === 'automatic' && styles.trackingModeTextActive
              ]}>
                Automatic Tracking
              </Text>
              {trackingMode === 'automatic' && (
                <Icon name="check-circle" size={20} color="#2E7D32" />
              )}
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[
                styles.trackingModeOption,
                trackingMode === 'manual' && styles.trackingModeActive
              ]}
              onPress={() => setTrackingMode('manual')}
            >
              <Icon 
                name="touch-app" 
                size={20} 
                color={trackingMode === 'manual' ? '#2E7D32' : '#666'} 
              />
              <Text style={[
                styles.trackingModeText,
                trackingMode === 'manual' && styles.trackingModeTextActive
              ]}>
                Manual Check-in/out
              </Text>
              {trackingMode === 'manual' && (
                <Icon name="check-circle" size={20} color="#2E7D32" />
              )}
            </TouchableOpacity>
          </View>

          {trackingMode === 'automatic' && (
            <View style={styles.automaticControls}>
              <View style={styles.monitoringStatus}>
                <Text style={styles.statusLabel}>
                  Automatic Tracking: {monitoring ? 'Active' : 'Inactive'}
                </Text>
                <Switch
                  value={monitoring}
                  onValueChange={monitoring ? stopAutomaticTracking : startAutomaticTracking}
                  trackColor={{ false: '#ccc', true: '#2E7D32' }}
                  thumbColor={monitoring ? '#fff' : '#f4f3f4'}
                />
              </View>
              {monitoring && locationPermission && (
                <View style={[
                  styles.zoneChip,
                  currentAutoZone ? styles.zoneChipIn : styles.zoneChipOut
                ]}>
                  <Icon
                    name={currentAutoZone ? 'place' : 'info'}
                    size={16}
                    color={currentAutoZone ? '#2E7D32' : '#EF6C00'}
                  />
                  <Text
                    style={[
                      styles.zoneChipText,
                      currentAutoZone ? styles.zoneChipTextIn : styles.zoneChipTextOut
                    ]}
                    numberOfLines={1}
                  >
                    {currentAutoZone ? `In zone: ${currentAutoZone.name}` : 'Outside all zones'}
                  </Text>
                  {currentAutoZone && (
                    <Text style={styles.zoneChipSub} numberOfLines={1}>
                      ~{Math.round(currentAutoZone.distance)}m to center
                    </Text>
                  )}
                </View>
              )}
              {!locationPermission && (
                <TouchableOpacity
                  style={styles.permissionButton}
                  onPress={requestLocationPermission}
                >
                  <Icon name="location-off" size={16} color="#fff" />
                  <Text style={styles.permissionButtonText}>Grant Location Permission</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Active Sessions */}
        {activeSessions.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderIcon}>
                <Icon name="access-time" size={20} color="#fff" />
              </View>
              <Text style={styles.cardTitle}>Active Sessions</Text>
              <View style={styles.sessionCount}>
                <Text style={styles.sessionCountText}>{activeSessions.length}</Text>
              </View>
            </View>
            <View style={styles.sessionsContainer}>
              {activeSessions.map((session) => {
                const zone = zones.find(z => z.id === session.zone);
                return (
                  <View key={session.id} style={styles.activeSessionCard}>
                    <View style={styles.sessionHeader}>
                      <View style={styles.sessionIconContainer}>
                        <Icon name="location-on" size={18} color="#4CAF50" />
                      </View>
                      <Text style={styles.sessionZoneName}>{zone?.name || 'Unknown Zone'}</Text>
                      <View style={styles.activeIndicator}>
                        <View style={styles.pulseDot} />
                        <Text style={styles.activeText}>LIVE</Text>
                      </View>
                    </View>
                    <View style={styles.sessionDetails}>
                      <View style={styles.sessionDetailRow}>
                        <Icon name="schedule" size={14} color="#666" />
                        <Text style={styles.sessionDetailText}>
                          Started: {new Date(session.enter_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </Text>
                      </View>
                      <View style={styles.sessionDetailRow}>
                        <Icon name="timer" size={14} color="#4CAF50" />
                        <Text style={[styles.sessionDetailText, styles.durationText]}>
                          Duration: {formatDuration(session.enter_time)}
                        </Text>
                      </View>
                    </View>
                    {trackingMode === 'manual' && (
                      <TouchableOpacity
                        style={styles.modernCheckOutButton}
                        onPress={() => manualCheckOut(session.id)}
                      >
                        <Icon name="exit-to-app" size={16} color="#fff" />
                        <Text style={styles.modernButtonText}>Check Out</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Available Zones for Manual Check-in */}
        {trackingMode === 'manual' && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
                <View style={styles.cardHeaderIcon}>
                  <Icon name="location-on" size={20} color="#fff" />
                </View>
                <Text style={styles.cardTitle}>Available Zones</Text>
                <View style={styles.zoneCount}>
                  <Text style={styles.zoneCountText}>{zones.length}</Text>
                </View>
              </View>
            <View style={styles.zonesGrid}>
              {zones.map((zone) => {
                const hasAnyActiveSession = activeSessions.some(session => !session.exit_time);
                const hasActiveSession = activeSessions.some(session => session.zone === zone.id && !session.exit_time);
                let distance = null;
                let isInRange = false;
                
                if (currentLocation) {
                  distance = calculateDistance(
                    currentLocation.latitude,
                    currentLocation.longitude,
                    parseFloat(zone.latitude),
                    parseFloat(zone.longitude)
                  );
                  isInRange = distance <= zone.radius_meters;
                }

                const isCheckInDisabled = !isInRange || !currentLocation || hasAnyActiveSession;

                return (
                  <View key={zone.id} style={[styles.modernZoneCard, isInRange && styles.zoneCardInRange]}>
                    <View style={styles.zoneCardHeader}>
                      <View style={[styles.zoneStatusIndicator, isInRange ? styles.statusInRange : styles.statusOutOfRange]}>
                        <Icon name={isInRange ? "check-circle" : "radio-button-unchecked"} size={16} color={isInRange ? "#4CAF50" : "#ccc"} />
                      </View>
                      <Text style={styles.modernZoneName} numberOfLines={1}>{zone.name}</Text>
                    </View>
                    <View style={styles.zoneMetrics}>
                      <View style={styles.metricItem}>
                        <Icon name="radio-button-unchecked" size={12} color="#666" />
                        <Text style={styles.metricText}>{zone.radius_meters}m radius</Text>
                      </View>
                      {distance !== null && (
                        <View style={styles.metricItem}>
                          <Icon name="near-me" size={12} color={isInRange ? "#4CAF50" : "#FF9800"} />
                          <Text style={[styles.metricText, isInRange && styles.metricTextInRange]}>
                            {Math.round(distance)}m away
                          </Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.zoneActions}>
                      {isInRange && (
                        <View style={styles.rangeIndicator}>
                          <View style={styles.rangeDot} />
                          <Text style={styles.rangeText}>In Range</Text>
                        </View>
                      )}
                      {!hasActiveSession && (
                        <TouchableOpacity
                          style={[
                            styles.modernCheckInButton,
                            isCheckInDisabled && styles.modernButtonDisabled
                          ]}
                          onPress={() => manualCheckIn(zone.id)}
                          disabled={isCheckInDisabled || checkingInZoneId === zone.id}
                        >
                          <Icon name="login" size={14} color={(isCheckInDisabled || checkingInZoneId === zone.id) ? "#999" : "#fff"} />
                          <Text style={[
                            styles.modernButtonText,
                            (isCheckInDisabled || checkingInZoneId === zone.id) && styles.modernButtonTextDisabled
                          ]}>
                            {checkingInZoneId === zone.id ? 'Checking...' : 'Check In'}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {hasActiveSession && (
                        <View style={styles.modernActiveSessionBadge}>
                          <Icon name="check" size={12} color="#fff" />
                          <Text style={styles.modernActiveSessionText}>Active</Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Recent Sessions */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderIcon}>
              <Icon name="history" size={20} color="#fff" />
            </View>
            <Text style={styles.cardTitle}>Recent Sessions</Text>
            <View style={styles.sessionCount}>
              <Text style={styles.sessionCountText}>{recentSessions.length}</Text>
            </View>
          </View>
          {recentSessions.length > 0 ? (
            <View style={styles.sessionsContainer}>
              {recentSessions.slice(0, 5).map((session) => {
                const zone = zones.find(z => z.id === session.zone);
                const isActive = !session.exit_time;
                const sessionDate = new Date(session.enter_time);
                const exitDate = session.exit_time ? new Date(session.exit_time) : null;
                
                return (
                  <View key={session.id} style={[styles.modernHistoryCard, isActive && styles.activeHistoryCard]}>
                    <View style={styles.historyCardHeader}>
                      <View style={styles.historyIconContainer}>
                        <Icon name={isActive ? "radio-button-checked" : "check-circle"} size={18} color={isActive ? "#4CAF50" : "#666"} />
                      </View>
                      <View style={styles.historyMainInfo}>
                        <Text style={styles.modernHistoryZone}>{zone?.name || 'Unknown Zone'}</Text>
                        <Text style={styles.modernHistoryDate}>
                          {sessionDate.toLocaleDateString('en-US', { 
                            weekday: 'short', 
                            month: 'short', 
                            day: 'numeric' 
                          })}
                        </Text>
                      </View>
                      <View style={[styles.modernHistoryStatus, isActive ? styles.statusActive : styles.statusCompleted]}>
                        <View style={[styles.statusDot, isActive ? styles.activeDot : styles.completedDot]} />
                        <Text style={[styles.modernStatusText, isActive ? styles.activeStatusText : styles.completedStatusText]}>
                          {isActive ? 'LIVE' : 'DONE'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.historyTimeInfo}>
                      <View style={styles.timeRow}>
                        <Icon name="schedule" size={14} color="#666" />
                        <Text style={styles.timeText}>
                          {sessionDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                          {exitDate && ` - ${exitDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`}
                        </Text>
                      </View>
                      {session.exit_time && (
                        <View style={styles.timeRow}>
                          <Icon name="timer" size={14} color="#4CAF50" />
                          <Text style={styles.durationText}>
                            {formatDuration(session.enter_time, session.exit_time)}
                          </Text>
                        </View>
                      )}
                      {isActive && (
                        <View style={styles.timeRow}>
                          <Icon name="timer" size={14} color="#FF9800" />
                          <Text style={styles.liveDurationText}>
                            {formatDuration(session.enter_time)} (ongoing)
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Icon name="history" size={48} color="#ccc" />
              <Text style={styles.emptyStateText}>No attendance sessions yet</Text>
              <Text style={styles.emptyStateSubtext}>Your attendance history will appear here</Text>
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 15,
    fontSize: 16,
    color: '#666',
  },
  header: {
    backgroundColor: '#2E7D32',
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 34,
  },
  content: {
    padding: 20,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
  },
  cardHeaderIcon: {
    backgroundColor: '#2E7D32',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sessionCount: {
    backgroundColor: '#E8F5E8',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 24,
    alignItems: 'center',
  },
  sessionCountText: {
    color: '#2E7D32',
    fontSize: 12,
    fontWeight: 'bold',
  },
  zoneCount: {
    backgroundColor: '#E8F5E8',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 24,
    alignItems: 'center',
  },
  zoneCountText: {
     color: '#2E7D32',
     fontSize: 12,
     fontWeight: 'bold',
   },
   trackingBadge: {
     backgroundColor: '#E3F2FD',
     borderRadius: 12,
     paddingHorizontal: 8,
     paddingVertical: 4,
   },
   trackingBadgeText: {
     color: '#1976D2',
     fontSize: 10,
     fontWeight: 'bold',
   },
  sessionsContainer: {
    gap: 12,
  },
  activeSessionCard: {
    backgroundColor: '#F8FFF8',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
  },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sessionIconContainer: {
    backgroundColor: '#E8F5E8',
    borderRadius: 16,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  sessionZoneName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  activeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#fff',
    marginRight: 4,
  },
  activeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  sessionDetails: {
    gap: 8,
    marginBottom: 12,
  },
  sessionDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sessionDetailText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 8,
  },
  durationText: {
    color: '#4CAF50',
    fontWeight: '500',
  },
  modernCheckOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f44336',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 6,
  },
  modernButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  zonesGrid: {
    gap: 12,
  },
  modernZoneCard: {
    backgroundColor: '#FAFAFA',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  zoneCardInRange: {
    backgroundColor: '#F8FFF8',
    borderColor: '#4CAF50',
  },
  zoneCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  zoneStatusIndicator: {
    marginRight: 8,
  },
  statusInRange: {
    // Additional styling for in-range status
  },
  statusOutOfRange: {
    // Additional styling for out-of-range status
  },
  modernZoneName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  zoneMetrics: {
    gap: 6,
    marginBottom: 12,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricText: {
    fontSize: 12,
    color: '#666',
    marginLeft: 6,
  },
  metricTextInRange: {
    color: '#4CAF50',
    fontWeight: '500',
  },
  zoneActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rangeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rangeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4CAF50',
    marginRight: 4,
  },
  rangeText: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '500',
  },
  modernCheckInButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    gap: 4,
  },
  modernButtonDisabled: {
    backgroundColor: '#E0E0E0',
  },
  modernButtonTextDisabled: {
    color: '#999',
  },
  modernActiveSessionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  modernActiveSessionText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  modernHistoryCard: {
    backgroundColor: '#FAFAFA',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#E0E0E0',
  },
  activeHistoryCard: {
    backgroundColor: '#F8FFF8',
    borderLeftColor: '#4CAF50',
  },
  historyCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  historyIconContainer: {
    marginRight: 12,
  },
  historyMainInfo: {
    flex: 1,
  },
  modernHistoryZone: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  modernHistoryDate: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  modernHistoryStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusActive: {
    backgroundColor: '#4CAF50',
  },
  statusCompleted: {
    backgroundColor: '#666',
  },
  statusDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginRight: 4,
  },
  activeDot: {
    backgroundColor: '#fff',
  },
  completedDot: {
    backgroundColor: '#fff',
  },
  modernStatusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  activeStatusText: {
    color: '#fff',
  },
  completedStatusText: {
    color: '#fff',
  },
  historyTimeInfo: {
    gap: 6,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 8,
  },
  liveDurationText: {
    fontSize: 14,
    color: '#FF9800',
    marginLeft: 8,
    fontWeight: '500',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    marginTop: 12,
    fontWeight: '500',
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#ccc',
    marginTop: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginLeft: 12,
    flex: 1,
  },
  trackingModeContainer: {
    marginTop: 10,
  },
  trackingModeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    marginBottom: 10,
  },
  trackingModeActive: {
    borderColor: '#2E7D32',
    backgroundColor: '#f1f8e9',
  },
  trackingModeText: {
    fontSize: 16,
    color: '#666',
    marginLeft: 10,
    flex: 1,
  },
  trackingModeTextActive: {
    color: '#2E7D32',
    fontWeight: '600',
  },
  automaticControls: {
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  monitoringStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statusLabel: {
    fontSize: 16,
    color: '#333',
  },
  permissionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF9800',
    padding: 12,
    borderRadius: 8,
  },
  permissionButtonText: {
    color: '#fff',
    fontWeight: '600',
    marginLeft: 5,
  },
  sessionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    marginBottom: 10,
  },
  sessionInfo: {
    flex: 1,
  },
  sessionZone: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  sessionTime: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  sessionDuration: {
    fontSize: 14,
    color: '#4CAF50',
    marginTop: 2,
    fontWeight: '500',
  },
  checkOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f44336',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  checkOutButtonText: {
    color: '#fff',
    fontWeight: '600',
    marginLeft: 5,
    fontSize: 12,
  },
  zoneItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    marginBottom: 10,
  },
  zoneInfo: {
    flex: 1,
  },
  zoneName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  zoneRadius: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  zoneDistance: {
    fontSize: 14,
    color: '#FF9800',
    marginTop: 2,
    fontWeight: '500',
  },
  zoneDistanceInRange: {
    color: '#4CAF50',
  },
  checkInButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  checkInButtonDisabled: {
    backgroundColor: '#ccc',
  },
  checkInButtonText: {
    color: '#fff',
    fontWeight: '600',
    marginLeft: 5,
    fontSize: 12,
  },
  activeSessionBadge: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeSessionText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    marginBottom: 10,
  },
  historyInfo: {
    flex: 1,
  },
  historyZone: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  historyDate: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  historyTime: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  historyDuration: {
    fontSize: 14,
    color: '#4CAF50',
    marginTop: 2,
    fontWeight: '500',
  },
  historyStatus: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  historyStatusActive: {
    backgroundColor: '#4CAF50',
  },
  historyStatusCompleted: {
    backgroundColor: '#666',
  },
  historyStatusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  historyStatusTextActive: {
    color: '#fff',
  },
  historyStatusTextCompleted: {
    color: '#fff',
  },
  noDataText: {
     textAlign: 'center',
     color: '#666',
     fontStyle: 'italic',
     padding: 20,
   },
   zoneChip: {
     flexDirection: 'row',
     alignItems: 'center',
     backgroundColor: '#F5F5F5',
     paddingHorizontal: 12,
     paddingVertical: 8,
     borderRadius: 20,
     marginTop: 10,
     gap: 6,
   },
   zoneChipIn: {
     backgroundColor: '#E8F5E8',
     borderWidth: 1,
     borderColor: '#4CAF50',
   },
   zoneChipOut: {
     backgroundColor: '#FFF3E0',
     borderWidth: 1,
     borderColor: '#FF9800',
   },
   zoneChipText: {
     fontSize: 14,
     fontWeight: '500',
     flex: 1,
   },
   zoneChipTextIn: {
     color: '#2E7D32',
   },
   zoneChipTextOut: {
     color: '#EF6C00',
   },
   zoneChipSub: {
     fontSize: 12,
     color: '#666',
   },
 });
 
 export default AttendanceScreen;