import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL } from '../config/api';

const AuthContext = createContext({});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [userData, setUserData] = useState(null);
  const [tokens, setTokens] = useState({ access: null, refresh: null });
  const [isVerified, setIsVerified] = useState(false);

  const checkAuthStatus = async () => {
    try {
      setIsLoading(true);
      
      // Get stored tokens and user data
      const [accessToken, refreshToken, userDataString] = await Promise.all([
        AsyncStorage.getItem('access_token'),
        AsyncStorage.getItem('refresh_token'),
        AsyncStorage.getItem('user_data')
      ]);

      if (accessToken && refreshToken && userDataString) {
        // Verify token is still valid by making a test API call
        const isValid = await verifyToken(accessToken);
        
        if (isValid) {
          // Token is valid, restore authentication state
          setTokens({ access: accessToken, refresh: refreshToken });
          const parsedUser = JSON.parse(userDataString);
          setUserData(parsedUser);
          setIsAuthenticated(true);
          await loadVerificationStatus(parsedUser);
        } else {
          // Token is invalid, try to refresh
          const refreshed = await refreshAccessToken(refreshToken);
          if (refreshed) {
            setIsAuthenticated(true);
            await loadVerificationStatus(JSON.parse(userDataString));
          } else {
            // Refresh failed, clear stored data
            await clearAuthData();
          }
        }
      }
    } catch (error) {
      console.error('Error checking auth status:', error);
      await clearAuthData();
    } finally {
      setIsLoading(false);
    }
  };

  // Check for stored authentication data on app startup
  useEffect(() => {
    checkAuthStatus();
  }, []);

  const loadVerificationStatus = async (maybeUser = null) => {
    try {
      const currentUser = maybeUser || userData;
      if (!currentUser?.student_id) {
        setIsVerified(false);
        return;
      }

      // Check verification status from database instead of local storage
      const accessToken = tokens.access || await AsyncStorage.getItem('access_token');
      if (!accessToken) {
        setIsVerified(false);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/verification-status/`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setIsVerified(data.success && data.is_verified);
        
        // Update local storage for offline fallback (optional)
        if (data.success && data.is_verified) {
          await SecureStore.setItemAsync('verified_student_id', String(currentUser.student_id));
        } else {
          await SecureStore.deleteItemAsync('verified_student_id').catch(() => {});
        }
      } else {
        // Fallback to local storage if API fails
        const storedId = await SecureStore.getItemAsync('verified_student_id');
        setIsVerified(storedId && String(storedId) === String(currentUser.student_id));
      }
    } catch (error) {
      console.warn('Failed to load verification status from database, using local fallback:', error?.message || error);
      // Fallback to local storage if network request fails
      try {
        const currentUser = maybeUser || userData;
        const storedId = await SecureStore.getItemAsync('verified_student_id');
        setIsVerified(storedId && currentUser?.student_id && String(storedId) === String(currentUser.student_id));
      } catch (fallbackError) {
        console.warn('Local fallback also failed:', fallbackError?.message || fallbackError);
        setIsVerified(false);
      }
    }
  };

  const markVerified = async () => {
    try {
      if (!userData?.student_id) return false;
      
      // Store locally first for immediate UI update
      await SecureStore.setItemAsync('verified_student_id', String(userData.student_id));
      setIsVerified(true);
      
      // The verification should already be stored in database by the verification API
      // But we can optionally refresh the status to ensure consistency
      setTimeout(() => {
        loadVerificationStatus();
      }, 1000);
      
      return true;
    } catch (error) {
      console.error('Failed to store verification status:', error);
      return false;
    }
  };

  const clearVerificationStatus = async () => {
    try {
      await SecureStore.deleteItemAsync('verified_student_id');
    } catch (error) {
      console.warn('Failed to clear verification status:', error?.message || error);
    } finally {
      setIsVerified(false);
    }
  };

  const verifyToken = async (token) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/dashboard/`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      return response.ok;
    } catch (error) {
      console.error('Token verification failed:', error);
      return false;
    }
  };

  const refreshAccessToken = async (refreshToken) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/token/refresh/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          refresh: refreshToken,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const newAccessToken = data.access;
        await AsyncStorage.setItem('access_token', newAccessToken);
        setTokens(prev => ({ ...prev, access: newAccessToken }));
        const userDataString = await AsyncStorage.getItem('user_data');
        if (userDataString) {
          const parsedUser = JSON.parse(userDataString);
          setUserData(parsedUser);
          await loadVerificationStatus(parsedUser);
        }
        return true;
      }
      return false;
    } catch (error) {
      console.error('Token refresh failed:', error);
      return false;
    }
  };

  const login = async (accessToken, refreshToken, user) => {
    try {
      // Store tokens and user data
      await Promise.all([
        AsyncStorage.setItem('access_token', accessToken),
        AsyncStorage.setItem('refresh_token', refreshToken),
        AsyncStorage.setItem('user_data', JSON.stringify(user))
      ]);
      
      // Update state
      setTokens({ access: accessToken, refresh: refreshToken });
      setUserData(user);
      setIsAuthenticated(true);
      await loadVerificationStatus(user);
      
      return true;
    } catch (error) {
      console.error('Login storage error:', error);
      return false;
    }
  };

  const logout = async () => {
    try {
      await clearAuthData();
      setIsAuthenticated(false);
      setUserData(null);
      setTokens({ access: null, refresh: null });
      await clearVerificationStatus();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const clearAuthData = async () => {
    try {
      await AsyncStorage.multiRemove([
        'access_token',
        'refresh_token',
        'user_data'
      ]);
    } catch (error) {
      console.error('Error clearing auth data:', error);
    }
  };

  const refreshVerificationStatus = async () => {
    await loadVerificationStatus();
  };

  const value = {
    isAuthenticated,
    isLoading,
    userData,
    tokens,
    isVerified,
    markVerified,
    refreshVerificationStatus,
    login,
    logout,
    checkAuthStatus,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;