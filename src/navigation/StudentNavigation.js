import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';
import StudentLogin from '../components/StudentLogin';
import StudentRegistration from '../components/StudentRegistration';
import StudentDashboard from '../components/StudentDashboard';
import AttendanceScreen from '../components/AttendanceScreen';
import ProfileScreen from '../components/ProfileScreen';
import ForgotPassword from '../components/ForgotPassword';
import IdVerificationScreen from '../components/IdVerificationScreen';
import ChatScreen from '../components/ChatScreen';

const Stack = createStackNavigator();

// Loading component for authentication check
const LoadingScreen = () => {
  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#FF6B35" />
    </View>
  );
};

// Navigation component that uses auth context
const AppNavigator = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName={isAuthenticated ? "Dashboard" : "Login"}
        screenOptions={{
          headerStyle: {
            backgroundColor: '#2E7D32',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
          headerShown: false, // Hide header for custom designs
        }}
      >
        {!isAuthenticated ? (
          // Auth Stack - Only show when not authenticated
          <>
            <Stack.Screen 
              name="Login" 
              component={StudentLogin}
              options={{ title: 'Student Login' }}
            />
            <Stack.Screen 
              name="Registration" 
              component={StudentRegistration}
              options={{ title: 'Student Registration' }}
            />
            <Stack.Screen 
              name="ForgotPassword" 
              component={ForgotPassword}
              options={{ title: 'Reset Password' }}
            />
          </>
        ) : (
          // App Stack - Only show when authenticated
          <>
            <Stack.Screen 
              name="Dashboard" 
              component={StudentDashboard}
              options={{ 
                title: 'Dashboard',
                gestureEnabled: false, // Prevent swipe back from dashboard
              }}
            />
            <Stack.Screen 
              name="Attendance" 
              component={AttendanceScreen}
              options={{ 
                title: 'Attendance Tracking',
                headerShown: true, // Show header for attendance screen
              }}
            />
            <Stack.Screen 
              name="Profile" 
              component={ProfileScreen}
              options={{ 
                title: 'Profile',
                headerShown: true, // Show header for profile screen
              }}
            />
            <Stack.Screen 
              name="IdVerification" 
              component={IdVerificationScreen}
              options={{ 
                title: 'ID Verification',
                headerShown: true, // Show header for ID verification screen
              }}
            />
            <Stack.Screen 
              name="Chat" 
              component={ChatScreen}
              options={{ 
                title: 'Chat with Tonic 2.0 AI',
                headerShown: false, // Custom header in component
              }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

// Main component with AuthProvider
const StudentNavigation = () => {
  return (
    <AuthProvider>
      <AppNavigator />
    </AuthProvider>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
});

export default StudentNavigation;