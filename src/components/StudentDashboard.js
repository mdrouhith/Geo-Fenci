import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons as Icon } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../config/api';

const StudentDashboard = ({ navigation }) => {
  const { logout, userData: authUserData, isVerified, refreshVerificationStatus } = useAuth();
  const [userData, setUserData] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadUserData();
    fetchDashboardData();
    // Refresh verification status when component mounts
    refreshVerificationStatus();
  }, []);

  // Refresh verification status when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      // Refresh verification status when dashboard comes into focus
      refreshVerificationStatus();
    }, [refreshVerificationStatus])
  );

  const loadUserData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('user_data');
      if (userDataString) {
        setUserData(JSON.parse(userDataString));
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const fetchDashboardData = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const response = await fetch(`${API_BASE_URL}/api/dashboard/`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        setDashboardData(data);
        if (data.student) {
          setUserData(data.student);
        }
      } else if (response.status === 401) {
        handleLogout();
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDashboardData();
    setRefreshing(false);
  };

  const handleLogout = async () => {
    try {
      await logout();
      // Navigation will be handled automatically by AuthContext state change
    } catch (error) {
      console.error('Error during logout:', error);
    }
  };

  const confirmLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', onPress: handleLogout, style: 'destructive' },
      ]
    );
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };



  const quickActions = [
    {
      id: 1,
      title: 'Attendance',
      subtitle: 'Mark attendance',
      icon: 'location-on',
      color: '#4CAF50',
      onPress: () => navigation.navigate('Attendance'),
    },
    {
      id: 2,
      title: 'Profile',
      subtitle: 'Manage your profile',
      icon: 'person',
      color: '#2196F3',
      onPress: () => navigation.navigate('Profile'),
    },
    {
      id: 3,
      title: 'ID Verification',
      subtitle: 'Verify your identity',
      icon: 'verified-user',
      color: '#9C27B0',
      onPress: () => navigation.navigate('IdVerification'),
    },
    {
      id: 4,
      title: 'Schedule',
      subtitle: 'View class schedule',
      icon: 'schedule',
      color: '#FF9800',
      onPress: () => navigation.navigate('Schedule'),
    },
    {
      id: 5,
      title: 'Notifications',
      subtitle: 'Check updates',
      icon: 'notifications',
      color: '#9C27B0',
      onPress: () => navigation.navigate('Notifications'),
    },
    {
      id: 6,
      title: 'Chat with Tonic 2.0 AI',
      subtitle: 'AI Assistant',
      icon: 'smart-toy',
      color: '#667eea',
      onPress: () => navigation.navigate('Chat'),
    },
  ];

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="school" size={60} color="#2E7D32" />
        <Text style={styles.loadingText}>Loading Dashboard...</Text>
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.userInfo}>
            <View style={styles.avatar}>
              <Icon name="person" size={32} color="#fff" />
            </View>
            <View style={styles.userDetails}>
              <Text style={styles.greeting}>{getGreeting()}!</Text>
              <Text style={styles.userName}>{userData?.full_name || 'Student'}</Text>
              <Text style={styles.userRole}>ID: {userData?.student_id}</Text>
              <Text style={styles.userDepartment}>{userData?.department_name || 'Department'}</Text>
            </View>
          </View>
          <TouchableOpacity 
            style={styles.logoutButton} 
            onPress={confirmLogout}
            activeOpacity={0.7}
          >
            <Icon name="logout" size={22} color="#fff" />
          </TouchableOpacity>
        </View>
        
        {/* Status Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusItem}>
            <Icon name={isVerified ? 'verified' : 'error-outline'} size={22} color={isVerified ? '#4CAF50' : '#dc2626'} />
            <Text style={styles.statusText}>{isVerified ? 'Verified Student' : 'Not Verified'}</Text>
          </View>
          <View style={styles.statusItem}>
            <Icon name="school" size={22} color="#FFD700" />
            <Text style={styles.statusText}>
              {userData?.department_name ? userData.department_name.replace('Department', 'Dept.') : 'Department'}
            </Text>
          </View>
        </View>
      </View>

      {/* Quick Stats */}
      <View style={styles.statsContainer}>
        <Text style={styles.sectionTitle}>Quick Overview</Text>
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Icon name="event-available" size={30} color="#4CAF50" />
            <Text style={styles.statNumber}>{dashboardData?.attendance_percentage || '0'}%</Text>
            <Text style={styles.statLabel}>Attendance</Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="assignment" size={30} color="#2196F3" />
            <Text style={styles.statNumber}>{dashboardData?.total_sessions || '0'}</Text>
            <Text style={styles.statLabel}>Total Sessions</Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="today" size={30} color="#FF9800" />
            <Text style={styles.statNumber}>{dashboardData?.present_days || '0'}</Text>
            <Text style={styles.statLabel}>Present Days</Text>
          </View>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsContainer}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.actionsGrid}>
          {quickActions.map((action) => (
            <TouchableOpacity
              key={action.id}
              style={styles.actionCard}
              onPress={action.onPress}
            >
              <View style={[styles.actionIcon, { backgroundColor: action.color }]}>
                <Icon name={action.icon} size={24} color="#fff" />
              </View>
              <Text style={styles.actionTitle}>{action.title}</Text>
              <Text style={styles.actionSubtitle}>{action.subtitle}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Recent Activity */}
      <View style={styles.activityContainer}>
        <Text style={styles.sectionTitle}>Recent Activity</Text>
        <View style={styles.activityCard}>
          {dashboardData?.recent_sessions?.length > 0 ? (
            dashboardData.recent_sessions.map((session, index) => (
              <View key={index} style={styles.activityItem}>
                <Icon 
                  name={session.status === 'present' ? 'check-circle' : 'cancel'} 
                  size={20} 
                  color={session.status === 'present' ? '#4CAF50' : '#f44336'} 
                />
                <View style={styles.activityDetails}>
                  <Text style={styles.activityTitle}>{session.date}</Text>
                  <Text style={styles.activitySubtitle}>
                    {session.status === 'present' ? 'Present' : 'Absent'} - {session.duration || 'N/A'}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyActivity}>
              <Icon name="event-note" size={40} color="#ccc" />
              <Text style={styles.emptyActivityText}>No recent activity</Text>
            </View>
          )}
        </View>
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>© 2024 Varendra University</Text>
        <Text style={styles.footerSubtext}>Student Portal v1.0</Text>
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
    backgroundColor: '#1a1a2e',
    paddingTop: 50,
    paddingBottom: 30,
    paddingHorizontal: 15,
    borderBottomLeftRadius: 35,
    borderBottomRightRadius: 35,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 12,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    position: 'relative',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 65,
    height: 65,
    borderRadius: 32.5,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
    borderWidth: 3,
    borderColor: '#e74c3c',
    shadowColor: '#e74c3c',
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  userDetails: {
    flex: 1,
  },
  greeting: {
    color: '#fff',
    fontSize: 16,
    opacity: 0.9,
    fontWeight: '500',
  },
  userName: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 4,
    letterSpacing: 0.8,
  },
  userRole: {
    color: '#e74c3c',
    fontSize: 14,
    opacity: 0.9,
    marginTop: 4,
    fontWeight: '600',
  },
  userDepartment: {
    color: '#fff',
    fontSize: 13,
    opacity: 0.8,
    marginTop: 2,
    fontWeight: '500',
    flexWrap: 'wrap',
    maxWidth: '85%',
  },
  logoutButton: {
    backgroundColor: '#e74c3c',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#e74c3c',
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 6,
    borderWidth: 2,
    borderColor: '#c0392b',
    position: 'absolute',
    right: 0,
    top: 12,
  },
  statusCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 25,
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderColor: 'rgba(231, 76, 60, 0.3)',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  statusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 5,
  },
  statusText: {
    color: '#fff',
    marginLeft: 10,
    fontSize: 14,
    fontWeight: '500',
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  statsContainer: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 5,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 10,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
    textAlign: 'center',
  },
  actionsContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    alignItems: 'center',
    width: '48%',
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  actionIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  actionSubtitle: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  activityContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  activityCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  activityDetails: {
    marginLeft: 15,
    flex: 1,
  },
  activityTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  activitySubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  emptyActivity: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  emptyActivityText: {
    fontSize: 16,
    color: '#999',
    marginTop: 10,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  footerText: {
    color: '#666',
    fontSize: 12,
  },
  footerSubtext: {
    color: '#999',
    fontSize: 10,
    marginTop: 2,
  },
});

export default StudentDashboard;