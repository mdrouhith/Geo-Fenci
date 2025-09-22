import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Modal,
  TextInput,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import api, { API_BASE_URL } from '../config/api';

const ProfileScreen = ({ navigation }) => {
  const { logout, userData: authUserData } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userData, setUserData] = useState(null);
  const [profileData, setProfileData] = useState(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [showPasswords, setShowPasswords] = useState({
    oldPassword: false,
    newPassword: false,
    confirmPassword: false
  });

  useEffect(() => {
    loadProfileData();
    // Use auth context user data if available
    if (authUserData) {
      setUserData(authUserData);
    }
  }, [authUserData]);

  const loadProfileData = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const userDataStr = await AsyncStorage.getItem('user_data');

      if (token && userDataStr) {
        const user = JSON.parse(userDataStr);
        setUserData(user);

        // Fetch additional profile data from API using centralized axios instance
        const response = await api.get('/api/profile/');
        setProfileData(response.data);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
      if (error?.response?.status === 401) {
        await logout();
      } else {
        Alert.alert('Error', 'Failed to load profile data');
      }
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfileData();
    setRefreshing(false);
  };

  const handleChangePassword = async () => {
    // Reset previous errors
    setPasswordErrors({});

    // Validate required fields
    const errors = {};
    if (!passwordForm.oldPassword.trim()) {
      errors.oldPassword = 'Current password is required';
    }
    if (!passwordForm.newPassword.trim()) {
      errors.newPassword = 'New password is required';
    }
    if (!passwordForm.confirmPassword.trim()) {
      errors.confirmPassword = 'Password confirmation is required';
    }

    // Validate password strength
    if (passwordForm.newPassword && passwordForm.newPassword.length < 8) {
      errors.newPassword = 'Password must be at least 8 characters long';
    }

    // Check for complexity requirements
    if (passwordForm.newPassword && passwordForm.newPassword.length >= 8) {
      const hasUpperCase = /[A-Z]/.test(passwordForm.newPassword);
      const hasLowerCase = /[a-z]/.test(passwordForm.newPassword);
      const hasNumbers = /\d/.test(passwordForm.newPassword);
      const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(passwordForm.newPassword);

      if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
        errors.newPassword = 'Password must contain uppercase, lowercase, and numbers';
      }
    }

    // Validate password match
    if (passwordForm.newPassword && passwordForm.confirmPassword &&
        passwordForm.newPassword !== passwordForm.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }

    // Check if new password is same as current
    if (passwordForm.oldPassword && passwordForm.newPassword &&
        passwordForm.oldPassword === passwordForm.newPassword) {
      errors.newPassword = 'New password must be different from current password';
    }

    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors);
      return;
    }

    setPasswordLoading(true);

    try {
      const response = await api.post('/api/change-password/', {
        current_password: passwordForm.oldPassword,
        new_password: passwordForm.newPassword,
        confirm_password: passwordForm.confirmPassword,
      });

      const data = response.data;

      Alert.alert(
        'Success',
        'Password changed successfully. Your session will remain active.',
        [{
          text: 'OK',
          onPress: () => {
            setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
            setPasswordErrors({});
            setShowPasswordModal(false);
          }
        }]
      );
    } catch (error) {
      if (error?.response) {
        const { status, data } = error.response;
        if (status === 401) {
          Alert.alert('Error', 'Session expired. Please login again.');
          await logout();
        } else if (status === 400) {
          if (data?.error && String(data.error).includes('Current password')) {
            setPasswordErrors({ oldPassword: data.error });
          } else {
            Alert.alert('Error', data?.error || 'Invalid input. Please check your entries.');
          }
        } else {
          Alert.alert('Error', data?.error || 'Failed to change password. Please try again.');
        }
      } else {
        console.error('Password change error:', error);
        Alert.alert('Error', 'Network error. Please check your connection and try again.');
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      // Navigation will be handled automatically by AuthContext state change
    } catch (error) {
      console.error('Error during logout:', error);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="person" size={60} color="#2E7D32" />
        <Text style={styles.loadingText}>Loading Profile...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView 
        style={styles.scrollContainer}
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
          <Text style={styles.headerTitle}>Profile</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.content}>
          {/* Profile Card */}
          <View style={styles.profileCard}>
            <View style={styles.avatarContainer}>
              <View style={styles.avatar}>
                <Icon name="person" size={50} color="#fff" />
              </View>
            </View>
            
            <Text style={styles.userName}>
              {userData?.first_name} {userData?.last_name}
            </Text>
            <Text style={styles.userEmail}>{userData?.email}</Text>
            <Text style={styles.userRole}>Student</Text>
          </View>

          {/* Profile Information */}
          <View style={styles.infoCard}>
            <View style={styles.cardHeader}>
              <Icon name="school" size={24} color="#1976D2" />
              <Text style={styles.cardTitle}>Academic Information</Text>
            </View>
            
            <View style={styles.infoItem}>
              <View style={styles.infoIconContainer}>
                <Icon name="badge" size={20} color="#1976D2" />
              </View>
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Student ID</Text>
                <Text style={styles.infoValue}>{profileData?.student_id || userData?.student_id || 'N/A'}</Text>
              </View>
            </View>
            
            <View style={styles.infoItem}>
              <View style={styles.infoIconContainer}>
                <Icon name="domain" size={20} color="#1976D2" />
              </View>
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Department</Text>
                <Text style={styles.infoValue}>{profileData?.department_name || userData?.department || 'N/A'}</Text>
              </View>
            </View>
            
            <View style={styles.infoItem}>
              <View style={styles.infoIconContainer}>
                <Icon name="calendar-today" size={20} color="#1976D2" />
              </View>
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Section & Batch</Text>
                <Text style={styles.infoValue}>{profileData?.section && profileData?.batch ? `${profileData.section} - ${profileData.batch}` : userData?.section && userData?.batch ? `${userData.section} - ${userData.batch}` : 'N/A'}</Text>
              </View>
            </View>
            
            <View style={styles.infoItem}>
              <View style={styles.infoIconContainer}>
                <Icon name="email" size={20} color="#1976D2" />
              </View>
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Email Address</Text>
                <Text style={styles.infoValue}>{userData?.email || 'N/A'}</Text>
              </View>
            </View>
          </View>

          {/* Account Settings */}
          <View style={styles.settingsCard}>
            <View style={styles.cardHeader}>
              <Icon name="settings" size={24} color="#FF6B35" />
              <Text style={styles.cardTitle}>Account Settings</Text>
            </View>
            
            <TouchableOpacity 
              style={styles.settingItem}
              onPress={() => setShowPasswordModal(true)}
            >
              <View style={styles.settingIconContainer}>
                <Icon name="lock" size={20} color="#FF6B35" />
              </View>
              <Text style={styles.settingText}>Change Password</Text>
              <Icon name="chevron-right" size={20} color="#999" />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.settingItem}>
              <View style={styles.settingIconContainer}>
                <Icon name="notifications" size={20} color="#FF6B35" />
              </View>
              <Text style={styles.settingText}>Notification Settings</Text>
              <Icon name="chevron-right" size={20} color="#999" />
            </TouchableOpacity>
          </View>

          {/* Logout Button */}
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Icon name="logout" size={20} color="#fff" />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      
      {/* Change Password Modal */}
      <Modal
        visible={showPasswordModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowPasswordModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Password</Text>
              <TouchableOpacity 
                onPress={() => {
                  setShowPasswordModal(false);
                  setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
                  setPasswordErrors({});
                  setShowPasswords({ oldPassword: false, newPassword: false, confirmPassword: false });
                }}
              >
                <Icon name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalContent}>
              <Text style={styles.securityNote}>
                🔒 For your security, please verify your current password before setting a new one.
              </Text>
              
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Current Password *</Text>
                <View style={styles.passwordInputContainer}>
                  <TextInput
                    style={[styles.passwordInput, passwordErrors.oldPassword && styles.inputError, styles.passwordInputWithIcon]}
                    placeholder="Enter current password"
                    secureTextEntry={!showPasswords.oldPassword}
                    value={passwordForm.oldPassword}
                    onChangeText={(text) => {
                      setPasswordForm({...passwordForm, oldPassword: text});
                      if (passwordErrors.oldPassword) {
                        setPasswordErrors({...passwordErrors, oldPassword: null});
                      }
                    }}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowPasswords({...showPasswords, oldPassword: !showPasswords.oldPassword})}
                  >
                    <Text style={styles.eyeIcon}>{showPasswords.oldPassword ? '👁️' : '👁️‍🗨️'}</Text>
                  </TouchableOpacity>
                </View>
                {passwordErrors.oldPassword && (
                  <Text style={styles.errorText}>{passwordErrors.oldPassword}</Text>
                )}
              </View>
              
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>New Password *</Text>
                <View style={styles.passwordInputContainer}>
                  <TextInput
                    style={[styles.passwordInput, passwordErrors.newPassword && styles.inputError, styles.passwordInputWithIcon]}
                    placeholder="Minimum 8 characters with uppercase, lowercase & numbers"
                    secureTextEntry={!showPasswords.newPassword}
                    value={passwordForm.newPassword}
                    onChangeText={(text) => {
                      setPasswordForm({...passwordForm, newPassword: text});
                      if (passwordErrors.newPassword) {
                        setPasswordErrors({...passwordErrors, newPassword: null});
                      }
                    }}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowPasswords({...showPasswords, newPassword: !showPasswords.newPassword})}
                  >
                    <Text style={styles.eyeIcon}>{showPasswords.newPassword ? '👁️' : '👁️‍🗨️'}</Text>
                  </TouchableOpacity>
                </View>
                {passwordErrors.newPassword && (
                  <Text style={styles.errorText}>{passwordErrors.newPassword}</Text>
                )}
                <Text style={styles.passwordHint}>
                  Password must contain: uppercase, lowercase, numbers (min 8 chars)
                </Text>
              </View>
              
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Confirm New Password *</Text>
                <View style={styles.passwordInputContainer}>
                  <TextInput
                    style={[styles.passwordInput, passwordErrors.confirmPassword && styles.inputError, styles.passwordInputWithIcon]}
                    placeholder="Re-enter your new password"
                    secureTextEntry={!showPasswords.confirmPassword}
                    value={passwordForm.confirmPassword}
                    onChangeText={(text) => {
                      setPasswordForm({...passwordForm, confirmPassword: text});
                      if (passwordErrors.confirmPassword) {
                        setPasswordErrors({...passwordErrors, confirmPassword: null});
                      }
                    }}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowPasswords({...showPasswords, confirmPassword: !showPasswords.confirmPassword})}
                  >
                    <Text style={styles.eyeIcon}>{showPasswords.confirmPassword ? '👁️' : '👁️‍🗨️'}</Text>
                  </TouchableOpacity>
                </View>
                {passwordErrors.confirmPassword && (
                  <Text style={styles.errorText}>{passwordErrors.confirmPassword}</Text>
                )}
              </View>
              
              <TouchableOpacity 
                style={[styles.changePasswordButton, passwordLoading && styles.disabledButton]}
                onPress={handleChangePassword}
                disabled={passwordLoading}
              >
                <Text style={styles.changePasswordText}>
                  {passwordLoading ? 'Changing...' : 'Change Password'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  scrollContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1976D2',
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    marginRight: 40,
  },
  headerSpacer: {
    width: 40,
  },
  content: {
    padding: 20,
  },
  profileCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
  },
  avatarContainer: {
    marginBottom: 20,
  },
  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#1976D2',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  userName: {
    fontSize: 26,
    fontWeight: '700',
    color: '#2C3E50',
    marginBottom: 6,
  },
  userEmail: {
    fontSize: 16,
    color: '#7B8794',
    marginBottom: 6,
  },
  userRole: {
    fontSize: 14,
    color: '#1976D2',
    fontWeight: '600',
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#2C3E50',
    marginLeft: 12,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    paddingVertical: 8,
  },
  infoIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 14,
    color: '#7B8794',
    marginBottom: 4,
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 16,
    color: '#2C3E50',
    fontWeight: '600',
  },
  settingsCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F5',
  },
  settingIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFF3E0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  settingText: {
    flex: 1,
    fontSize: 16,
    color: '#2C3E50',
    fontWeight: '500',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E53E3E',
    borderRadius: 12,
    padding: 16,
    marginBottom: 32,
    shadowColor: '#E53E3E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    marginLeft: 8,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 15,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#2C3E50',
  },
  modalContent: {
    padding: 24,
  },
  inputContainer: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2C3E50',
    marginBottom: 8,
  },
  passwordInput: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    backgroundColor: '#F8F9FA',
    color: '#2C3E50',
  },
  changePasswordButton: {
    backgroundColor: '#1976D2',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#1976D2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  changePasswordText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  disabledButton: {
    backgroundColor: '#B0BEC5',
    shadowOpacity: 0,
    elevation: 0,
  },
  // Error and validation styles
  errorText: {
    color: '#E53E3E',
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  inputError: {
    borderColor: '#E53E3E',
    borderWidth: 2,
    backgroundColor: '#FFF5F5',
  },
  securityNote: {
    backgroundColor: '#E3F2FD',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    fontSize: 14,
    color: '#1565C0',
    textAlign: 'center',
    fontWeight: '500',
  },
  passwordHint: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
  },
  // Password input with eye button styles
  passwordInputContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInputWithIcon: {
    flex: 1,
    paddingRight: 50,
  },
  eyeButton: {
    position: 'absolute',
    right: 12,
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  eyeIcon: {
    fontSize: 18,
    color: '#666',
  },
});

export default ProfileScreen;