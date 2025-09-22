import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  Image,
  Animated,
  StatusBar,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons as Icon } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import api from '../config/api';

const { width, height } = Dimensions.get('window');

const StudentLogin = ({ navigation }) => {
  const { login } = useAuth();
  const [formData, setFormData] = useState({
    student_id: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [focusedInput, setFocusedInput] = useState(null);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const logoScale = useRef(new Animated.Value(0.8)).current;
  
  useEffect(() => {
    // Initial animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.student_id.trim()) {
      newErrors.student_id = 'Student ID is required';
    }
    
    if (!formData.password) {
      newErrors.password = 'Password is required';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    if (!validateForm()) {
      return;
    }
    setLoading(true);
    try {
      // Correct endpoint: backend exposes /api/login/
      const response = await api.post('/api/login/', {
        student_id: formData.student_id,
        password: formData.password,
      });

      let data = response?.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch (e) {
          throw new Error('Unexpected response from server. Please try again later.');
        }
      }

      if (data?.access_token && data?.refresh_token && data?.user) {
        const loginSuccess = await login(data.access_token, data.refresh_token, data.user);
        if (!loginSuccess) {
          Alert.alert('Error', 'Failed to save login data. Please try again.');
        }
      } else {
        Alert.alert('Login Failed', data?.error || data?.message || 'Invalid credentials');
      }
    } catch (error) {
      // Handle Axios errors and network issues gracefully
      if (error?.response) {
        const { status, data } = error.response;
        if (status === 403) {
          Alert.alert(
            'Account Pending Approval',
            'Your registration is pending admin approval. Please wait for admin verification or contact support.',
            [{ text: 'OK' }]
          );
        } else if (status === 400) {
          Alert.alert('Login Failed', data?.error || data?.message || 'Invalid credentials');
        } else {
          Alert.alert('Error', data?.error || data?.message || 'Login failed. Please try again.');
        }
      } else {
        Alert.alert('Error', `Network error: ${error?.message || 'Unable to connect to server'}. Please try again.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const updateFormData = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const handleForgotPassword = () => {
    navigation.navigate('ForgotPassword');
  };

  return (
    <> 
      <StatusBar barStyle="light-content" backgroundColor="#E55100" />
      <LinearGradient
        colors={['#FF8C42', '#FF6B35', '#E55100', '#BF360C']}
        style={styles.container}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <KeyboardAvoidingView 
          style={styles.keyboardContainer} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Animated.View 
            style={[
              styles.header,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            <Animated.View 
              style={[
                styles.logoContainer,
                {
                  transform: [{ scale: logoScale }]
                }
              ]}
            >
              <View style={styles.logoGlow}>
                <Image
                  source={require('../../assets/dept.jpeg')}
                  style={styles.logo}
                  resizeMode="cover"
                />
              </View>
            </Animated.View>
            <Animated.Text 
              style={[
                styles.title,
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: slideAnim }]
                }
              ]}
            >
              Varendra University
            </Animated.Text>
            <Animated.Text 
              style={[
                styles.subtitle,
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: slideAnim }]
                }
              ]}
            >
              Student Portal
            </Animated.Text>
          </Animated.View>

        <Animated.View 
          style={[
            styles.form,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Student ID</Text>
            <View style={[
              styles.inputContainer,
              focusedInput === 'student_id' && styles.inputContainerFocused,
              errors.student_id && styles.inputError
            ]}>
              <View style={styles.inputIconContainer}>
                <Icon name="person" size={22} color={focusedInput === 'student_id' ? '#FF6B35' : '#FF8C42'} style={styles.inputIcon} />
              </View>
              <TextInput
                style={styles.input}
                value={formData.student_id}
                onChangeText={(value) => updateFormData('student_id', value)}
                onFocus={() => setFocusedInput('student_id')}
                onBlur={() => setFocusedInput(null)}
                placeholder="Enter your Student ID"
                placeholderTextColor="#999"
                keyboardType="numeric"
                maxLength={9}
              />
            </View>
            {errors.student_id && <Text style={styles.errorText}>{errors.student_id}</Text>}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={[
              styles.inputContainer,
              focusedInput === 'password' && styles.inputContainerFocused,
              errors.password && styles.inputError
            ]}>
              <View style={styles.inputIconContainer}>
                <Icon name="lock" size={22} color={focusedInput === 'password' ? '#FF6B35' : '#FF8C42'} style={styles.inputIcon} />
              </View>
              <TextInput
                style={[styles.input, styles.passwordInput]}
                value={formData.password}
                onChangeText={(value) => updateFormData('password', value)}
                onFocus={() => setFocusedInput('password')}
                onBlur={() => setFocusedInput(null)}
                placeholder="Enter your password"
                placeholderTextColor="#999"
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={() => setShowPassword(!showPassword)}
                activeOpacity={0.7}
              >
                <Icon 
                  name={showPassword ? 'visibility-off' : 'visibility'} 
                  size={22} 
                  color={focusedInput === 'password' ? '#FF6B35' : '#FF8C42'} 
                />
              </TouchableOpacity>
            </View>
            {errors.password && <Text style={styles.errorText}>{errors.password}</Text>}
          </View>

          <TouchableOpacity
            style={styles.forgotPassword}
            onPress={handleForgotPassword}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.25)', 'rgba(255, 255, 255, 0.15)']}
              style={styles.forgotPasswordGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
            </LinearGradient>
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity
          style={[styles.loginButton, loading && styles.loginButtonDisabled]}
          onPress={handleLogin}
          disabled={loading}
          activeOpacity={0.9}
        >
          <LinearGradient
            colors={loading ? ['#ccc', '#aaa'] : ['#FFFFFF', '#F8F8F8', '#FFFFFF']}
            style={styles.loginButtonGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            {loading ? (
              <View style={styles.buttonContent}>
                <ActivityIndicator color="#FF6B35" size="small" style={styles.loadingIcon} />
                <Text style={styles.loginButtonText}>Signing In...</Text>
              </View>
            ) : (
              <View style={styles.buttonContent}>
                <Icon name="login" size={20} color="#FF6B35" style={styles.buttonIcon} />
                <Text style={styles.loginButtonText}>Sign In</Text>
              </View>
            )}
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <View style={styles.dividerTextContainer}>
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.3)', 'rgba(255, 255, 255, 0.2)']}
              style={styles.dividerTextGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Text style={styles.dividerText}>OR</Text>
            </LinearGradient>
          </View>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={styles.registerLink}
          onPress={() => navigation.navigate('Registration')}
          activeOpacity={0.8}
        >
          <LinearGradient
            colors={['rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.1)']}
            style={styles.registerLinkGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Icon name="person-add" size={20} color="#FFFFFF" style={styles.registerIcon} />
            <Text style={styles.registerLinkText}>Don't have an account? </Text>
            <Text style={styles.registerLinkTextBold}>Register Now</Text>
          </LinearGradient>
        </TouchableOpacity>

        <Animated.View 
          style={[
            styles.footer,
            {
              opacity: fadeAnim,
            }
          ]}
        >
          <View style={styles.footerContent}>
            <Icon name="security" size={16} color="rgba(255, 255, 255, 0.7)" style={styles.footerIcon} />
            <Text style={styles.footerText}>© 2025 Varendra University</Text>
          </View>
          <Text style={styles.footerSubtext}>Secure Student Portal • Protected by SSL</Text>
          <Text style={styles.creditText}>Developed by Ruhit Rahman</Text>
        </Animated.View>
      </KeyboardAvoidingView>
    </LinearGradient>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: width < 400 ? 15 : 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 30,
    paddingBottom: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  logoContainer: {
    width: width < 400 ? width * 0.2 : width * 0.22,
    height: width < 400 ? width * 0.2 : width * 0.22,
    borderRadius: width < 400 ? (width * 0.2) / 2 : (width * 0.22) / 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: width < 400 ? 15 : 20,
  },
  logoGlow: {
    width: width < 400 ? width * 0.18 : width * 0.2,
    height: width < 400 ? width * 0.18 : width * 0.2,
    borderRadius: width < 400 ? (width * 0.18) / 2 : (width * 0.2) / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FFFFFF',
    shadowOffset: {
      width: 0,
      height: 0,
    },
    shadowOpacity: 0.6,
    shadowRadius: width < 400 ? 10 : 15,
    elevation: width < 400 ? 10 : 15,
  },
  logo: {
    width: width < 400 ? width * 0.16 : width * 0.18,
    height: width < 400 ? width * 0.16 : width * 0.18,
    borderRadius: width < 400 ? (width * 0.16) / 2 : (width * 0.18) / 2,
    overflow: 'hidden',
  },
  title: {
    fontSize: width < 400 ? 24 : 28,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 6,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: width < 400 ? 14 : 16,
    color: 'rgba(255, 255, 255, 0.95)',
    textAlign: 'center',
    fontWeight: '600',
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  form: {
    flex: 1,
    paddingHorizontal: width < 400 ? 15 : 20,
    paddingTop: 10,
  },

  inputGroup: {
    marginBottom: width < 400 ? 15 : 18,
  },
  label: {
    fontSize: width * 0.04,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 10,
    marginLeft: 5,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 12,
    paddingHorizontal: width < 400 ? 12 : 15,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 107, 53, 0.3)',
  },
  inputContainerFocused: {
    borderColor: '#FF6B35',
    backgroundColor: 'rgba(255, 255, 255, 1)',
    shadowColor: '#FF6B35',
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 12,
    transform: [{ scale: 1.02 }],
  },
  inputIconContainer: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 107, 53, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    paddingVertical: width < 400 ? 14 : 16,
    fontSize: width < 400 ? 14 : 16,
    color: '#333',
    fontWeight: '500',
  },
  passwordInput: {
    paddingRight: 50,
  },
  eyeIcon: {
    position: 'absolute',
    right: 15,
    padding: 8,
  },
  inputError: {
    borderColor: '#FF5722',
    borderWidth: 2,
  },
  errorText: {
    color: '#FFFFFF',
    fontSize: width * 0.035,
    marginTop: 8,
    marginLeft: 5,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 25,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  forgotPasswordGradient: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 15,
  },
  forgotPasswordText: {
    color: '#FFFFFF',
    fontSize: width * 0.035,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 25,
  },
  dividerLine: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 1,
  },
  dividerTextContainer: {
    marginHorizontal: 20,
    borderRadius: 15,
    overflow: 'hidden',
  },
  dividerTextGradient: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 15,
  },
  dividerText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  registerLink: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 25,
    marginBottom: 20,
  },
  registerLinkGradient: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 25,
    borderRadius: 18,
  },
  registerIcon: {
    marginRight: 10,
  },
  registerLinkText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: width * 0.04,
    fontWeight: '500',
  },
  registerLinkTextBold: {
    color: '#FFFFFF',
    fontSize: width * 0.04,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  loginButton: {
    borderRadius: 12,
    marginBottom: 20,
    marginHorizontal: 5,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 8,
  },
  loginButtonGradient: {
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginButtonDisabled: {
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonIcon: {
    marginRight: 8,
  },
  loadingIcon: {
    marginRight: 8,
  },
  loginButtonText: {
    color: '#FF6B35',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },

  footer: {
    alignItems: 'center',
    paddingBottom: 30,
    paddingTop: 10,
  },
  footerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  footerIcon: {
    marginRight: 8,
  },
  footerText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: width * 0.03,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  footerSubtext: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: width * 0.025,
    marginTop: 4,
    fontWeight: '400',
  },
  creditText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: width * 0.022,
    marginTop: 6,
    fontWeight: '300',
    fontStyle: 'italic',
  },
});

export default StudentLogin;