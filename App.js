import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { StyleSheet, Text, View, TextInput, Alert, FlatList, Platform, Switch, TouchableOpacity, ScrollView, Dimensions, Animated } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import Constants from 'expo-constants';

const TASK_NAME = 'GEOFENCE_TASK';
const { width } = Dimensions.get('window');

// Varendra University Modern Color Palette
const colors = {
  primary: '#c44d2d',      // Varendra University Red
  primaryLight: '#d66b4a',
  primaryDark: '#a03d24',
  secondary: '#2563eb',    // Modern blue accent
  accent: '#f59e0b',       // Golden accent
  success: '#059669',      // Success green
  danger: '#dc2626',       // Error red
  warning: '#d97706',      // Warning orange
  background: '#fafafa',   // Clean light background
  surface: '#ffffff',      // Pure white surface
  surfaceElevated: '#ffffff',
  cardBackground: '#f8fafc', // Subtle card background
  text: '#111827',         // Rich dark text
  textSecondary: '#6b7280', // Medium gray text
  textLight: '#9ca3af',    // Light gray text
  border: '#e5e7eb',       // Subtle border
  borderFocus: '#c44d2d',  // Focus border (university red)
  shadow: '#000000',       // Deep shadow
  gradient: {
    primary: ['#c44d2d', '#a03d24'],
    secondary: ['#2563eb', '#1d4ed8'],
    accent: ['#f59e0b', '#d97706']
  }
};

function resolveApiBaseUrl() {
  const cfg = Constants?.expoConfig || {};
  const extra = cfg?.extra || {};
  // Ensure web uses the correct host (10.0.2.2 does NOT work in browsers)
  if (Platform.OS === 'web') {
    try {
      const url = new URL(typeof window !== 'undefined' ? window.location.href : 'http://localhost:8081');
      const host = url.hostname || 'localhost';
      if (host === 'localhost' || host === '127.0.0.1') return 'http://localhost:8000';
      return `http://${host}:8000`;
    } catch (_) {
      return 'http://localhost:8000';
    }
  }
  // Prefer LAN IP from Expo hostUri when available (works for emulator & physical device)
  const hostUri = cfg.hostUri || '';
  const host = hostUri.split(':')[0];
  if (host && /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return `http://${host}:8000`;
  }
  // Then fall back to explicit override
  if (extra.apiBaseUrl) return extra.apiBaseUrl;
  // Android emulator default host mapping
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000';
  // iOS simulator default host mapping
  if (Platform.OS === 'ios') return 'http://localhost:8000';
  // Fallback for dev
  return 'http://localhost:8000';
}

const API_BASE_URL = resolveApiBaseUrl();
const api = axios.create({ baseURL: API_BASE_URL });

// Add request interceptor to include auth token
api.interceptors.request.use(
  async (config) => {
    const storedToken = await AsyncStorage.getItem('token');
    if (storedToken) {
      config.headers.Authorization = `Bearer ${storedToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Global token refresh handler
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  
  failedQueue = [];
};

// Add response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        }).catch(err => {
          return Promise.reject(err);
        });
      }
      
      originalRequest._retry = true;
      isRefreshing = true;
      
      try {
        const storedRefreshToken = await AsyncStorage.getItem('refreshToken');
        if (!storedRefreshToken) {
          throw new Error('No refresh token available');
        }
        
        const { data } = await axios.post(`${API_BASE_URL}/api/token/refresh/`, {
          refresh: storedRefreshToken
        });
        
        const newAccessToken = data?.access;
        if (!newAccessToken) {
          throw new Error('No access token received from refresh');
        }
        
        await AsyncStorage.setItem('token', newAccessToken);
        
        // Update the original request with new token
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        
        processQueue(null, newAccessToken);
        
        return api(originalRequest);
      } catch (refreshError) {
        console.error('Token refresh failed:', refreshError);
        processQueue(refreshError, null);
         
         // Clear tokens and redirect to login
         await AsyncStorage.removeItem('token');
         await AsyncStorage.removeItem('refreshToken');
         
         // Force logout by clearing token state
         setTimeout(() => {
           // This will trigger a re-render and show login screen
         }, 100);
         
         return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }
    
    return Promise.reject(error);
  }
);

if (Platform.OS !== 'web') {
  TaskManager.defineTask(TASK_NAME, async ({ data, error }) => {
    if (error) {
      console.error('Geofencing task error:', error);
      return;
    }
    
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        console.log('No authentication token available for geofence event');
        return;
      }
      
      const { eventType, region } = data || {};
      if (!eventType || !region?.identifier) {
        console.error('Invalid geofence event data:', { eventType, region });
        return;
      }
      
      const transition = eventType === Location.GeofencingEventType.Enter ? 'ENTER' : 'EXIT';
      const zoneId = Number(region.identifier);
      
      if (isNaN(zoneId)) {
        console.error('Invalid zone identifier:', region.identifier);
        return;
      }
      
      console.log(`Submitting geofence event: ${transition} for zone ${zoneId}`);
      
      // Use axios directly with token for background task since api interceptors may not work in background
        const response = await axios.post(
          `${API_BASE_URL}/api/events/submit/`,
          { 
            zone: zoneId,  // Backend expects 'zone', not 'zone_id'
            transition 
          },
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );
      
      console.log('Geofence event submitted successfully:', response.data);
      
      // Auto-start location tracking when entering a zone
      if (transition === 'ENTER') {
        await AsyncStorage.setItem('autoStartTracking', 'true');
        console.log('Auto-start tracking flag set for zone entry');
      }
      
    } catch (e) {
      console.error('Failed to submit geofence event:', {
        message: e?.message || e,
        status: e?.response?.status,
        data: e?.response?.data,
        config: {
          url: e?.config?.url,
          method: e?.config?.method,
          data: e?.config?.data
        }
      });
      
      // If 401 error, try to refresh token
      if (e?.response?.status === 401) {
        try {
          const refreshToken = await AsyncStorage.getItem('refreshToken');
          if (refreshToken) {
            const { data: refreshData } = await axios.post(`${API_BASE_URL}/api/token/refresh/`, {
              refresh: refreshToken
            });
            
            if (refreshData?.access) {
              await AsyncStorage.setItem('token', refreshData.access);
              
              // Retry the original request with new token
               const retryResponse = await axios.post(
                 `${API_BASE_URL}/api/events/submit/`,
                 { 
                   zone: zoneId,
                   transition 
                 },
                 {
                   headers: { Authorization: `Bearer ${refreshData.access}` }
                 }
               );
              
              console.log('Geofence event submitted successfully after token refresh:', retryResponse.data);
              
              // Auto-start location tracking when entering a zone (retry case)
              if (transition === 'ENTER') {
                await AsyncStorage.setItem('autoStartTracking', 'true');
                console.log('Auto-start tracking flag set for zone entry (after token refresh)');
              }
            }
          }
        } catch (refreshError) {
          console.error('Failed to refresh token in background task:', refreshError);
        }
      }
    }
  });
}

// Custom Button Component
const CustomButton = ({ title, onPress, disabled, variant = 'primary', icon, loading, style }) => {
  const buttonStyle = [
    styles.button,
    variant === 'primary' && styles.buttonPrimary,
    variant === 'secondary' && styles.buttonSecondary,
    variant === 'danger' && styles.buttonDanger,
    variant === 'outline' && styles.buttonOutline,
    disabled && styles.buttonDisabled,
    style
  ];

  const textStyle = [
    styles.buttonText,
    variant === 'primary' && styles.buttonTextPrimary,
    variant === 'secondary' && styles.buttonTextSecondary,
    variant === 'danger' && styles.buttonTextDanger,
    variant === 'outline' && styles.buttonTextOutline,
    disabled && styles.buttonTextDisabled,
  ];

  return (
    <TouchableOpacity style={buttonStyle} onPress={onPress} disabled={disabled || loading}>
      <Text style={textStyle}>
        {loading ? 'Loading...' : title}
      </Text>
    </TouchableOpacity>
  );
};

// Status Card Component
const StatusCard = ({ title, subtitle, status, onToggle, showToggle = false }) => (
  <View style={styles.statusCard}>
    <View style={styles.statusCardContent}>
      <Text style={styles.statusCardTitle}>{title}</Text>
      {subtitle && <Text style={styles.statusCardSubtitle}>{subtitle}</Text>}
    </View>
    {showToggle && (
      <Switch
        value={status}
        onValueChange={onToggle}
        trackColor={{ false: colors.border, true: colors.primaryLight }}
        thumbColor={status ? colors.primary : colors.textLight}
      />
    )}
  </View>
);

export default function App() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState(null);
  const [zones, setZones] = useState([]);
  const [monitoring, setMonitoring] = useState(false);
  const [loading, setLoading] = useState(false);
  const [focusedInput, setFocusedInput] = useState(null);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [locationWatcher, setLocationWatcher] = useState(null);
  const [distancesToZones, setDistancesToZones] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Pulsing animation for live status
  useEffect(() => {
    if (locationWatcher) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.3,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [locationWatcher, pulseAnim]);

  useEffect(() => {
    const loadToken = async () => {
      try {
        const storedToken = await AsyncStorage.getItem('token');
        const storedRefreshToken = await AsyncStorage.getItem('refreshToken');
        if (storedToken && storedRefreshToken) {
          setToken(storedToken);
        }
      } catch (e) {
        console.error('Failed to load token:', e);
      }
    };
    loadToken();
    
    // Listen for token changes from interceptor
    const tokenCheckInterval = setInterval(async () => {
      try {
        const currentStoredToken = await AsyncStorage.getItem('token');
        if (currentStoredToken !== token) {
          setToken(currentStoredToken);
        }
      } catch (e) {
        console.error('Failed to check token:', e);
      }
    }, 1000); // Check every second
    
    return () => clearInterval(tokenCheckInterval);
  }, [token]);

  // Calculate distance between two coordinates using Haversine formula
  const calculateDistance = useCallback((lat1, lon1, lat2, lon2) => {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // Distance in meters
  }, []);

  // Update distances to all zones when location or zones change
  useEffect(() => {
    if (currentLocation && zones.length > 0) {
      const distances = zones.map(zone => {
        const distance = calculateDistance(
          currentLocation.latitude,
          currentLocation.longitude,
          zone.latitude,
          zone.longitude
        );
        return {
          zoneId: zone.id,
          zoneName: zone.name,
          distance: Math.round(distance),
          isInside: distance <= zone.radius_meters,
          zone: zone
        };
      });
      setDistancesToZones(distances);
    } else {
      setDistancesToZones([]);
    }
  }, [currentLocation, zones, calculateDistance]);

  // Start live location tracking
  const startLocationTracking = useCallback(async () => {
    try {
      if (Platform.OS === 'web') {
        Alert.alert('📱 Mobile App Required', 'Live location tracking requires the mobile app.');
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('📍 Permission Required', 'Location permission is needed for live tracking.');
        return;
      }

      // Get initial location
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setCurrentLocation(location.coords);

      // Start watching location changes
      const watcher = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 2000, // Update every 2 seconds
          distanceInterval: 1, // Update when moved 1 meter
        },
        (location) => {
          setCurrentLocation(location.coords);
          setLastUpdated(new Date());
        }
      );
      setLocationWatcher(watcher);
    } catch (error) {
      console.error('Location tracking error:', error);
      Alert.alert('❌ Error', 'Failed to start location tracking.');
    }
  }, []);

  // Stop live location tracking
  const stopLocationTracking = useCallback(async () => {
    if (locationWatcher) {
      locationWatcher.remove();
      setLocationWatcher(null);
    }
    setCurrentLocation(null);
    setDistancesToZones([]);
  }, [locationWatcher]);

  // Auto-start location tracking when user logs in and has zones
  useEffect(() => {
    if (token && zones.length > 0 && !locationWatcher) {
      // Only auto-start if not triggered by zone entry
      const checkAutoFlag = async () => {
        const autoStart = await AsyncStorage.getItem('autoStartTracking');
        if (autoStart !== 'true') {
          startLocationTracking();
        }
      };
      checkAutoFlag();
    }
  }, [token, zones, locationWatcher, startLocationTracking]);

  // Check for auto-start tracking flag (when student enters a zone)
  useEffect(() => {
    const checkAutoStartFlag = async () => {
      try {
        const autoStart = await AsyncStorage.getItem('autoStartTracking');
        console.log('Checking auto-start flag:', { autoStart, token: !!token, locationWatcher: !!locationWatcher });
        
        if (autoStart === 'true' && token) {
           console.log('Auto-starting location tracking due to zone entry');
           await startLocationTracking();
           // Clear the flag after starting
           await AsyncStorage.removeItem('autoStartTracking');
           // Show notification to user
           Alert.alert(
             '🎯 Smart Tracking Activated!',
             '✨ Live location tracking has been automatically started because you entered a campus zone.',
             [{ text: 'Got it!', style: 'default' }]
           );
         }
      } catch (error) {
        console.error('Error checking auto-start flag:', error);
      }
    };

    // Check immediately and then every 2 seconds
    console.log('Setting up auto-start tracking monitor');
    checkAutoStartFlag();
    const interval = setInterval(checkAutoStartFlag, 2000);

    return () => {
      console.log('Cleaning up auto-start tracking monitor');
      clearInterval(interval);
    };
   }, [token, locationWatcher, startLocationTracking]);

  // Token refresh function
  const refreshToken = useCallback(async () => {
    try {
      const storedRefreshToken = await AsyncStorage.getItem('refreshToken');
      if (!storedRefreshToken) {
        throw new Error('No refresh token available');
      }
      
      const { data } = await api.post('/api/token/refresh/', { 
        refresh: storedRefreshToken 
      });
      
      const newAccessToken = data?.access;
      if (!newAccessToken) {
        throw new Error('No access token received from refresh');
      }
      
      await AsyncStorage.setItem('token', newAccessToken);
      setToken(newAccessToken);
      return newAccessToken;
    } catch (error) {
      console.error('Token refresh failed:', error);
      // If refresh fails, logout user
      await logout();
      throw error;
    }
  }, []);

  const login = useCallback(async () => {
    if (!username || !password) {
      Alert.alert('📝 Missing Information', 'Please enter both username and password to continue.');
      return;
    }
    try {
      setLoading(true);
      const { data } = await api.post('/api/token/', { username, password });
      const access = data?.access;
      const refresh = data?.refresh;
      
      if (!access || !refresh) {
        throw new Error('Invalid token response from server');
      }
      
      await AsyncStorage.setItem('token', access);
      await AsyncStorage.setItem('refreshToken', refresh);
      setToken(access);
      Alert.alert('🎉 Welcome!', 'You have successfully logged in to the attendance system.');
    } catch (e) {
      console.error(e);
      const errorMessage = e?.response?.data?.detail || e?.message || 'Unable to connect to server';
      Alert.alert('❌ Login Failed', errorMessage);
    } finally {
      setLoading(false);
    }
  }, [username, password]);

  const logout = useCallback(async () => {
    await AsyncStorage.removeItem('token');
    await AsyncStorage.removeItem('refreshToken');
    setToken(null);
    setZones([]);
    if (monitoring) {
      try { await Location.stopGeofencingAsync(TASK_NAME); } catch {}
    }
    setMonitoring(false);
    await stopLocationTracking();
    Alert.alert('👋 Goodbye!', 'You have been logged out successfully.');
  }, [monitoring, stopLocationTracking]);

  // Remove authHeaders as interceptor now handles authentication

  const fetchZones = useCallback(async (showAlert = false) => {
    try {
      setLoading(true);
      const { data } = await api.get('/api/zones/');
      const zonesList = Array.isArray(data) ? data : [];
      setZones(zonesList);
      setLastUpdated(new Date());
      if (showAlert) {
        Alert.alert('📍 Zones Updated', `Found ${zonesList.length} active attendance zone${zonesList.length !== 1 ? 's' : ''}.`);
      }
    } catch (e) {
      console.error(e);
      if (e.response?.status !== 401 && showAlert) {
        Alert.alert('⚠️ Connection Error', 'Unable to load attendance zones. Please check your connection.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-refresh zones every 30 seconds when logged in
  useEffect(() => {
    let zoneRefreshInterval;
    
    if (token) {
      // Initial fetch
      fetchZones(false);
      
      // Set up periodic refresh
      zoneRefreshInterval = setInterval(() => {
        fetchZones(false); // Silent refresh without alerts
      }, 5000); // 5 seconds
    }
    
    return () => {
      if (zoneRefreshInterval) {
        clearInterval(zoneRefreshInterval);
      }
    };
  }, [token, fetchZones]);

  const requestPermissions = useCallback(async () => {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') throw new Error('Location permission is required for attendance tracking');
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== 'granted') throw new Error('Background location permission is required for automatic attendance');
  }, []);

  const startMonitoring = useCallback(async () => {
    try {
      if (!token) { 
        Alert.alert('🔐 Login Required', 'Please log in first to start attendance tracking.'); 
        return; 
      }
      if (!zones.length) { await fetchZones(); }
      
      // Check if geofencing is supported on this platform
      if (Platform.OS === 'web') {
        Alert.alert('📱 Mobile App Required', 'Attendance tracking requires the mobile app. This feature is not available in web browsers.');
        return;
      }
      
      await requestPermissions();
      const regions = zones.map(z => ({
        identifier: String(z.id),
        latitude: Number(z.latitude),
        longitude: Number(z.longitude),
        radius: Number(z.radius_meters),
        notifyOnEnter: true,
        notifyOnExit: true,
      }));
      if (!regions.length) { 
        Alert.alert('📍 No Zones Available', 'No attendance zones are currently active. Please contact your administrator.'); 
        return; 
      }
      
      // Check if geofencing is available
      const isAvailable = await Location.hasServicesEnabledAsync();
      if (!isAvailable) {
        Alert.alert('📍 Location Services Required', 'Please enable location services in your device settings to use attendance tracking.');
        return;
      }
      
      await Location.startGeofencingAsync(TASK_NAME, regions);
      setMonitoring(true);
      Alert.alert('✅ Tracking Started', 'Attendance tracking is now active. You will be automatically checked in/out when entering or leaving campus zones.');
    } catch (e) {
      console.error(e);
      Alert.alert('❌ Setup Failed', e?.message || 'Unable to start attendance tracking. Please try again.');
    }
  }, [token, zones, fetchZones, requestPermissions]);

  const stopMonitoring = useCallback(async () => {
    try {
      // Check if geofencing is supported on this platform
      if (Platform.OS === 'web') {
        Alert.alert('📱 Mobile App Required', 'Attendance tracking is only available on mobile devices.');
        return;
      }
      
      await Location.stopGeofencingAsync(TASK_NAME);
      setMonitoring(false);
      Alert.alert('⏹️ Tracking Stopped', 'Attendance tracking has been disabled.');
    } catch (e) {
      console.error(e);
      Alert.alert('❌ Error', 'Unable to stop tracking. Please try again.');
    }
  }, []);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" backgroundColor={colors.background} />
      
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.universityHeader}>🎓 Varendra University</Text>
        <Text style={styles.title}>Geo-Fence Attendance System</Text>
        <Text style={styles.subtitle}>Smart campus attendance for modern students</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {!token ? (
          /* Login Screen */
          <View style={styles.loginContainer}>
            <View style={styles.welcomeCard}>
              <Text style={styles.welcomeTitle}>Welcome to VU! 🌟</Text>
              <Text style={styles.welcomeText}>Sign in with your Varendra University credentials</Text>
              <Text style={styles.welcomeSubtext}>Experience seamless attendance tracking with our smart geo-fence technology</Text>
            </View>

            <View style={styles.formCard}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>👤 Username</Text>
                <TextInput
                  style={[
                    styles.input,
                    focusedInput === 'username' && styles.inputFocused
                  ]}
                  value={username}
                  onChangeText={setUsername}
                  onFocus={() => setFocusedInput('username')}
                  onBlur={() => setFocusedInput(null)}
                  placeholder="Enter your student ID or username"
                  placeholderTextColor={colors.textLight}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>🔒 Password</Text>
                <TextInput
                  style={[
                    styles.input,
                    focusedInput === 'password' && styles.inputFocused
                  ]}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => setFocusedInput('password')}
                  onBlur={() => setFocusedInput(null)}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.textLight}
                  secureTextEntry
                />
              </View>

              <CustomButton
                title="Sign In"
                onPress={login}
                disabled={loading || !username || !password}
                loading={loading}
                variant="primary"
                style={styles.loginButton}
              />
            </View>
          </View>
        ) : (
          /* Dashboard */
          <View style={styles.dashboard}>
            <View style={styles.welcomeBackCard}>
              <Text style={styles.universityName}>🎓 Varendra University</Text>
              <Text style={styles.welcomeBackTitle}>Welcome Back, Student! 👋</Text>
              <Text style={styles.welcomeBackText}>Smart Geo-Fence Attendance System</Text>
              <Text style={styles.welcomeBackSubtext}>Track your campus presence automatically</Text>
            </View>

            {/* Quick Actions */}
            <View style={styles.actionsCard}>
              <Text style={styles.sectionTitle}>📋 Quick Actions</Text>
              {lastUpdated && (
                <Text style={styles.liveUpdateText}>
                  🔄 Live updates • Last updated: {lastUpdated.toLocaleTimeString()}
                </Text>
              )}
              
              <CustomButton
                title="🔄 Refresh Zones"
                onPress={() => fetchZones(true)}
                disabled={loading}
                loading={loading}
                variant="outline"
                style={styles.actionButton}
              />

              <TouchableOpacity
                style={[styles.actionButton, { 
                  backgroundColor: locationWatcher ? colors.danger : colors.success 
                }]}
                onPress={locationWatcher ? stopLocationTracking : startLocationTracking}
              >
                <Text style={styles.actionButtonText}>
                  {locationWatcher ? '📍 Stop Live Tracking' : '📍 Start Live Tracking'}
                </Text>
              </TouchableOpacity>

              <StatusCard
                title="📍 Attendance Tracking"
                subtitle={monitoring ? "Currently tracking your location" : "Tap to enable automatic attendance"}
                status={monitoring}
                onToggle={(v) => v ? startMonitoring() : stopMonitoring()}
                showToggle={true}
              />
              
              {locationWatcher && (
                <View style={styles.autoTrackingCard}>
                  <Text style={styles.autoTrackingTitle}>🎯 Smart Auto-Tracking</Text>
                  <Text style={styles.autoTrackingText}>
                    ✨ Live tracking will automatically start when you enter any campus zone
                  </Text>
                </View>
              )}
            </View>

            {/* Live Location Card */}
            {currentLocation && distancesToZones.length > 0 && (
              <View style={styles.locationCard}>
                <View style={styles.locationHeader}>
                  <Text style={styles.sectionTitle}>📍 Live Location & Distances</Text>
                  <View style={styles.liveStatusIndicator}>
                     <Animated.View 
                       style={[
                         styles.liveStatusDot,
                         { transform: [{ scale: pulseAnim }] }
                       ]} 
                     />
                     <Text style={styles.liveStatusText}>LIVE</Text>
                   </View>
                </View>
                <View style={styles.locationInfo}>
                  <Text style={styles.locationLabel}>Current Position:</Text>
                  <Text style={styles.locationText}>
                    📍 {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
                  </Text>
                  {lastUpdated && (
                    <Text style={styles.locationTimestamp}>
                      🕒 Updated: {lastUpdated.toLocaleTimeString()}
                    </Text>
                  )}
                </View>
                <FlatList
                  data={distancesToZones}
                  keyExtractor={(item) => String(item.zoneId)}
                  scrollEnabled={false}
                  renderItem={({ item }) => (
                    <View style={[styles.distanceItem, item.isInside && styles.distanceItemInside]}>
                      <View style={styles.distanceHeader}>
                        <View style={styles.distanceNameContainer}>
                          <Text style={styles.distanceIcon}>
                            {item.isInside ? '✅' : '📍'}
                          </Text>
                          <Text style={styles.distanceName}>
                            {item.zoneName}
                          </Text>
                        </View>
                        <View style={styles.distanceValueContainer}>
                          <Text style={[styles.distanceValue, item.isInside && styles.distanceValueInside]}>
                            {item.distance}m
                          </Text>
                          {item.isInside && (
                            <View style={styles.insideBadge}>
                              <Text style={styles.insideBadgeText}>IN</Text>
                            </View>
                          )}
                        </View>
                      </View>
                      <View style={styles.distanceStatusContainer}>
                        <Text style={[styles.distanceStatus, item.isInside && styles.distanceStatusInside]}>
                          {item.isInside ? '🎯 You are inside this zone' : `🚶 ${Math.abs(item.distance - item.zone.radius_meters)}m to zone boundary`}
                        </Text>
                        <View style={[styles.distanceProgress, item.isInside && styles.distanceProgressInside]}>
                          <View 
                            style={[
                              styles.distanceProgressBar,
                              {
                                width: item.isInside ? '100%' : `${Math.max(10, Math.min(90, (item.zone.radius_meters / Math.max(item.distance, 1)) * 100))}%`
                              },
                              item.isInside && styles.distanceProgressBarInside
                            ]}
                          />
                        </View>
                      </View>
                    </View>
                  )}
                />
              </View>
            )}

            {/* Zones List */}
            {zones.length > 0 && (
              <View style={styles.zonesCard}>
                <Text style={styles.sectionTitle}>🏫 Active Campus Zones ({zones.length})</Text>
                <FlatList
                  data={zones}
                  keyExtractor={(item) => String(item.id)}
                  scrollEnabled={false}
                  renderItem={({ item }) => (
                    <View style={styles.zoneItem}>
                      <View style={styles.zoneHeader}>
                        <Text style={styles.zoneName}>📍 {item.name}</Text>
                        <View style={styles.zoneStatus}>
                          <Text style={styles.zoneStatusText}>Active</Text>
                        </View>
                      </View>
                      <Text style={styles.zoneDetails}>
                        📍 {Number(item.latitude).toFixed(5)}, {Number(item.longitude).toFixed(5)}
                      </Text>
                      <Text style={styles.zoneRadius}>
                        📏 Detection radius: {Number(item.radius_meters)}m
                      </Text>
                    </View>
                  )}
                />
              </View>
            )}

            {/* Logout */}
            <CustomButton
              title="👋 Sign Out"
              onPress={logout}
              variant="danger"
              style={styles.logoutButton}
            />
          </View>
        )}
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>🔗 Connected to: {API_BASE_URL}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    minHeight: '100%',
  },
  header: {
    backgroundColor: colors.primary,
    paddingTop: Platform.OS === 'ios' ? 64 : 44,
    paddingBottom: 36,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 12,
  },
  universityHeader: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.surface,
    textAlign: 'center',
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.surface,
    textAlign: 'center',
    marginBottom: 6,
    opacity: 0.95,
  },
  subtitle: {
    fontSize: 14,
    color: colors.surface,
    textAlign: 'center',
    opacity: 0.85,
    fontWeight: '500',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
  },
  
  // Login Styles
  loginContainer: {
    paddingTop: 24,
    paddingHorizontal: 4,
  },
  welcomeCard: {
    backgroundColor: colors.surface,
    padding: 32,
    borderRadius: 24,
    marginBottom: 24,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  welcomeText: {
    fontSize: 17,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    fontWeight: '500',
  },
  welcomeSubtext: {
    fontSize: 14,
    color: colors.textLight,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 22,
    fontWeight: '400',
    paddingHorizontal: 8,
  },
  universityName: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.surface,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  welcomeBackSubtext: {
    fontSize: 14,
    color: colors.surface,
    textAlign: 'center',
    opacity: 0.8,
    marginTop: 4,
  },
  formCard: {
    backgroundColor: colors.surface,
    padding: 32,
    borderRadius: 24,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inputGroup: {
    marginBottom: 24,
    position: 'relative',
  },
  inputLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 10,
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 20,
    fontSize: 16,
    backgroundColor: colors.cardBackground,
    color: colors.text,
    fontWeight: '500',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  inputFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButton: {
    marginTop: 16,
    backgroundColor: colors.primary,
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 16,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
    minHeight: 56,
  },
  loginButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.surface,
    textAlign: 'center',
    letterSpacing: 0.5,
  },

  // Dashboard Styles
  dashboard: {
    paddingTop: 20,
  },
  welcomeBackCard: {
    backgroundColor: colors.primary,
    padding: 28,
    borderRadius: 20,
    marginBottom: 24,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  welcomeBackTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.surface,
    marginBottom: 4,
  },
  welcomeBackText: {
    fontSize: 16,
    color: colors.surface,
    opacity: 0.9,
  },
  actionsCard: {
    backgroundColor: colors.surface,
    padding: 24,
    borderRadius: 20,
    marginBottom: 24,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 16,
  },
  liveUpdateText: {
    fontSize: 13,
    color: colors.secondary,
    marginBottom: 16,
    fontStyle: 'italic',
    textAlign: 'center',
    fontWeight: '500',
    backgroundColor: colors.cardBackground,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  actionButton: {
    marginVertical: 12,
    marginHorizontal: 6,
    paddingVertical: 18,
    paddingHorizontal: 28,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 6,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.surface,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusCardContent: {
    flex: 1,
  },
  statusCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  statusCardSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
  },

  // Zones Styles
  zonesCard: {
    backgroundColor: colors.surface,
    padding: 24,
    borderRadius: 20,
    marginBottom: 24,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  zoneItem: {
    padding: 18,
    backgroundColor: colors.cardBackground,
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  zoneHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  zoneName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  zoneStatus: {
    backgroundColor: colors.success,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  zoneStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.surface,
  },
  zoneDetails: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  zoneRadius: {
    fontSize: 14,
    color: colors.textSecondary,
  },

  // Button Styles
  button: {
    paddingVertical: 18,
    paddingHorizontal: 28,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  buttonSecondary: {
    backgroundColor: colors.secondary,
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  buttonDanger: {
    backgroundColor: colors.danger,
    shadowColor: colors.danger,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  buttonOutline: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  buttonDisabled: {
    backgroundColor: colors.textLight,
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  buttonTextPrimary: {
    color: colors.surface,
  },
  buttonTextSecondary: {
    color: colors.surface,
  },
  buttonTextDanger: {
    color: colors.surface,
  },
  buttonTextOutline: {
    color: colors.primary,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  buttonTextDisabled: {
    color: colors.surface,
  },
  logoutButton: {
    marginBottom: 20,
  },

  // Location Tracking Styles
  locationCard: {
    backgroundColor: colors.surface,
    padding: 24,
    borderRadius: 20,
    marginBottom: 24,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  locationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  liveStatusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fee2e2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  liveStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
    marginRight: 6,
  },
  liveStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#dc2626',
    letterSpacing: 0.5,
  },
  locationInfo: {
    backgroundColor: colors.background,
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  locationLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  locationText: {
    fontSize: 14,
    color: colors.text,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginBottom: 8,
  },
  locationTimestamp: {
    fontSize: 12,
    color: colors.textLight,
    fontStyle: 'italic',
  },
  distanceItem: {
    backgroundColor: colors.cardBackground,
    padding: 18,
    marginVertical: 8,
    borderRadius: 16,
    borderLeftWidth: 4,
    borderLeftColor: colors.warning,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  distanceItemInside: {
    backgroundColor: '#f0fdf4',
    borderLeftColor: colors.success,
    borderColor: colors.success,
    borderLeftWidth: 4,
    shadowColor: colors.success,
    shadowOpacity: 0.1,
  },
  distanceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  distanceNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  distanceIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  distanceName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  distanceValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  distanceValue: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.warning,
    marginRight: 8,
  },
  distanceValueInside: {
    color: colors.success,
  },
  insideBadge: {
    backgroundColor: colors.success,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  insideBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.surface,
    letterSpacing: 0.5,
  },
  distanceStatusContainer: {
    marginTop: 4,
  },
  distanceStatus: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 8,
    fontWeight: '500',
  },
  distanceStatusInside: {
    color: colors.success,
    fontWeight: '600',
  },
  distanceProgress: {
    height: 4,
    backgroundColor: '#f3f4f6',
    borderRadius: 2,
    overflow: 'hidden',
  },
  distanceProgressInside: {
    backgroundColor: '#dcfce7',
  },
  distanceProgressBar: {
    height: '100%',
    backgroundColor: colors.warning,
    borderRadius: 2,
  },
  distanceProgressBarInside: {
    backgroundColor: colors.success,
  },

  // Auto-tracking card
  autoTrackingCard: {
    backgroundColor: '#f0f9ff',
    padding: 16,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  autoTrackingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.secondary,
    marginBottom: 6,
  },
  autoTrackingText: {
    fontSize: 14,
    color: '#1e40af',
    lineHeight: 20,
  },

  // Footer
  footer: {
    padding: 16,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerText: {
    fontSize: 12,
    color: colors.textLight,
    textAlign: 'center',
  },
});
