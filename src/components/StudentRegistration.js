import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Modal,
  FlatList,
  Animated,
  Dimensions,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { MaterialIcons as Icon } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import api from '../config/api';

const { width, height } = Dimensions.get('window');

const StudentRegistration = ({ navigation }) => {
  const [formData, setFormData] = useState({
    full_name: '',
    student_id: '',
    section: '',
    batch: '',
    department: '',
    email: '',
    password: '',
    confirm_password: '',
  });
  
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [showDepartmentModal, setShowDepartmentModal] = useState(false);
  const [focusedInput, setFocusedInput] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    fetchDepartments();
    
    // Initial animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const fetchDepartments = async () => {
    try {
      const { data } = await api.get('/api/departments/');
      setDepartments(data);
    } catch (error) {
      console.error('Error fetching departments:', error?.response?.data || error.message);
    }
  };

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.full_name.trim()) {
      newErrors.full_name = 'Full name is required';
    } else if (formData.full_name.trim().split(' ').length < 1 || !formData.full_name.trim().split(' ')[0]) {
      newErrors.full_name = 'Please enter at least your first name';
    }
    
    if (!formData.student_id.trim()) {
      newErrors.student_id = 'Student ID is required';
    } else if (!/^\d{9}$/.test(formData.student_id)) {
      newErrors.student_id = 'Student ID must be exactly 9 digits';
    }
    
    if (!formData.section.trim()) {
      newErrors.section = 'Section is required';
    }
    
    if (!formData.batch.trim()) {
      newErrors.batch = 'Batch is required';
    }
    
    if (!formData.department) {
      newErrors.department = 'Department is required';
    }
    
    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Email is invalid';
    }
    
    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters';
    }
    
    if (formData.password !== formData.confirm_password) {
      newErrors.confirm_password = 'Passwords do not match';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }
    
    setLoading(true);
    
    try {
      const nameParts = formData.full_name.trim().split(' ');
      const payload = {
        first_name: nameParts[0] || '',
        last_name: nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'N/A',
        email: formData.email,
        password: formData.password,
        password_confirm: formData.confirm_password,
        student_id: formData.student_id,
        section: formData.section,
        batch: formData.batch,
        department: formData.department,
      };

      const resp = await api.post('/api/register/', payload);
      const data = resp.data;
      
      Alert.alert(
        'Registration Successful',
        'Your registration has been submitted for admin verification. You will be notified once approved.',
        [{ text: 'OK', onPress: () => {
          // Clear form and stay on registration screen
          setFormData({
            full_name: '',
            student_id: '',
            section: '',
            batch: '',
            department: '',
            email: '',
            password: '',
            confirm_password: '',
          });
        }}]
      );
    } catch (error) {
      console.error('Registration error:', error?.response?.data || error.message);
      
      if (error?.response?.data) {
        const errorData = error.response.data;
        
        // Handle field-specific validation errors
        if (typeof errorData === 'object' && !errorData.message) {
          const errorMessages = [];
          Object.keys(errorData).forEach(field => {
            if (Array.isArray(errorData[field])) {
              errorMessages.push(`${field}: ${errorData[field].join(', ')}`);
            } else {
              errorMessages.push(`${field}: ${errorData[field]}`);
            }
          });
          Alert.alert('Registration Failed', errorMessages.join('\n'));
        } else {
          const msg = errorData.message || errorData.detail || 'Registration failed. Please check your information and try again.';
          Alert.alert('Registration Failed', msg);
        }
      } else {
        Alert.alert('Registration Failed', 'Network error. Please check your connection and try again.');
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

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor="#1565C0" />
      <LinearGradient
        colors={['#1976D2', '#1565C0', '#0D47A1', '#0A3D91']}
        style={styles.container}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <KeyboardAvoidingView 
          style={styles.keyboardContainer} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView 
            style={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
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
              <View style={styles.logoContainer}>
                <LinearGradient
                  colors={['rgba(255, 255, 255, 0.3)', 'rgba(255, 255, 255, 0.1)']}
                  style={styles.logoGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Icon name="school" size={50} color="#FFFFFF" />
                </LinearGradient>
              </View>
              <Text style={styles.title}>Varendra University</Text>
              <Text style={styles.subtitle}>Student Registration</Text>
            </Animated.View>

      <View style={styles.form}>
        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Full Name</Text>
          <View style={[
            styles.inputContainer,
            focusedInput === 'full_name' && styles.inputContainerFocused,
            errors.full_name && styles.inputError
          ]}>
            <View style={styles.inputIconContainer}>
              <Icon name="person" size={20} color={focusedInput === 'full_name' ? '#1976D2' : '#64B5F6'} />
            </View>
            <TextInput
              style={styles.input}
              value={formData.full_name}
              onChangeText={(value) => updateFormData('full_name', value)}
              onFocus={() => setFocusedInput('full_name')}
              onBlur={() => setFocusedInput(null)}
              placeholder="Enter your full name"
              placeholderTextColor="#999"
            />
          </View>
          {errors.full_name && <Text style={styles.errorText}>{errors.full_name}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Student ID (9 digits)</Text>
          <View style={[
            styles.inputContainer,
            focusedInput === 'student_id' && styles.inputContainerFocused,
            errors.student_id && styles.inputError
          ]}>
            <View style={styles.inputIconContainer}>
              <Icon name="badge" size={20} color={focusedInput === 'student_id' ? '#1976D2' : '#64B5F6'} />
            </View>
            <TextInput
              style={styles.input}
              value={formData.student_id}
              onChangeText={(value) => updateFormData('student_id', value)}
              onFocus={() => setFocusedInput('student_id')}
              onBlur={() => setFocusedInput(null)}
              placeholder="123456789"
              placeholderTextColor="#999"
              keyboardType="numeric"
              maxLength={9}
            />
          </View>
          {errors.student_id && <Text style={styles.errorText}>{errors.student_id}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Section</Text>
          <View style={[
            styles.inputContainer,
            focusedInput === 'section' && styles.inputContainerFocused,
            errors.section && styles.inputError
          ]}>
            <View style={styles.inputIconContainer}>
              <Icon name="class" size={20} color={focusedInput === 'section' ? '#1976D2' : '#64B5F6'} />
            </View>
            <TextInput
              style={styles.input}
              value={formData.section}
              onChangeText={(value) => updateFormData('section', value)}
              onFocus={() => setFocusedInput('section')}
              onBlur={() => setFocusedInput(null)}
              placeholder="A, B, C, etc."
              placeholderTextColor="#999"
            />
          </View>
          {errors.section && <Text style={styles.errorText}>{errors.section}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Batch</Text>
          <View style={[
            styles.inputContainer,
            focusedInput === 'batch' && styles.inputContainerFocused,
            errors.batch && styles.inputError
          ]}>
            <View style={styles.inputIconContainer}>
              <Icon name="calendar-today" size={20} color={focusedInput === 'batch' ? '#1976D2' : '#64B5F6'} />
            </View>
            <TextInput
              style={styles.input}
              value={formData.batch}
              onChangeText={(value) => updateFormData('batch', value)}
              onFocus={() => setFocusedInput('batch')}
              onBlur={() => setFocusedInput(null)}
              placeholder="2024, 2023, etc."
              placeholderTextColor="#999"
              keyboardType="numeric"
            />
          </View>
          {errors.batch && <Text style={styles.errorText}>{errors.batch}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Department</Text>
          <TouchableOpacity
            style={[styles.pickerContainer, errors.department && styles.inputError]}
            onPress={() => setShowDepartmentModal(true)}
          >
            <View style={styles.inputIconContainer}>
              <Icon name="school" size={20} color="#64B5F6" />
            </View>
            <Text style={styles.pickerText}>
              {formData.department ? 
                departments.find(d => d.id === formData.department)?.name || 'Select Department' : 
                'Select Department'
              }
            </Text>
            <Icon name="arrow-drop-down" size={24} color="#64B5F6" />
          </TouchableOpacity>
          {errors.department && <Text style={styles.errorText}>{errors.department}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Email</Text>
          <View style={[
            styles.inputContainer,
            focusedInput === 'email' && styles.inputContainerFocused,
            errors.email && styles.inputError
          ]}>
            <View style={styles.inputIconContainer}>
              <Icon name="email" size={20} color={focusedInput === 'email' ? '#1976D2' : '#64B5F6'} />
            </View>
            <TextInput
              style={styles.input}
              value={formData.email}
              onChangeText={(value) => updateFormData('email', value)}
              onFocus={() => setFocusedInput('email')}
              onBlur={() => setFocusedInput(null)}
              placeholder="your.email@example.com"
              placeholderTextColor="#999"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Password</Text>
          <View style={[
            styles.inputContainer,
            focusedInput === 'password' && styles.inputContainerFocused,
            errors.password && styles.inputError
          ]}>
            <View style={styles.inputIconContainer}>
              <Icon name="lock" size={20} color={focusedInput === 'password' ? '#1976D2' : '#64B5F6'} />
            </View>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              value={formData.password}
              onChangeText={(value) => updateFormData('password', value)}
              onFocus={() => setFocusedInput('password')}
              onBlur={() => setFocusedInput(null)}
              placeholder="Minimum 8 characters"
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
                size={20} 
                color={focusedInput === 'password' ? '#1976D2' : '#64B5F6'} 
              />
            </TouchableOpacity>
          </View>
          {errors.password && <Text style={styles.errorText}>{errors.password}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            styles.inputGroup,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.label}>Confirm Password</Text>
          <View style={[
            styles.inputContainer,
            focusedInput === 'confirm_password' && styles.inputContainerFocused,
            errors.confirm_password && styles.inputError
          ]}>
            <View style={styles.inputIconContainer}>
              <Icon name="lock-outline" size={20} color={focusedInput === 'confirm_password' ? '#1976D2' : '#64B5F6'} />
            </View>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              value={formData.confirm_password}
              onChangeText={(value) => updateFormData('confirm_password', value)}
              onFocus={() => setFocusedInput('confirm_password')}
              onBlur={() => setFocusedInput(null)}
              placeholder="Re-enter your password"
              placeholderTextColor="#999"
              secureTextEntry={!showConfirmPassword}
            />
            <TouchableOpacity
              style={styles.eyeIcon}
              onPress={() => setShowConfirmPassword(!showConfirmPassword)}
              activeOpacity={0.7}
            >
              <Icon 
                name={showConfirmPassword ? 'visibility-off' : 'visibility'} 
                size={20} 
                color={focusedInput === 'confirm_password' ? '#1976D2' : '#64B5F6'} 
              />
            </TouchableOpacity>
          </View>
          {errors.confirm_password && <Text style={styles.errorText}>{errors.confirm_password}</Text>}
        </Animated.View>

        <Animated.View 
          style={[
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={loading ? ['#BDBDBD', '#9E9E9E'] : ['#1976D2', '#42A5F5']}
              style={styles.submitButtonGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Icon name="person-add" size={20} color="#fff" style={styles.submitButtonIcon} />
                  <Text style={styles.submitButtonText}>Create Account</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </Animated.View>

        <Animated.View 
          style={[
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <TouchableOpacity
            style={styles.loginLink}
            onPress={() => {
              // Navigate back since Login is the previous screen in the stack
              navigation.goBack();
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.loginLinkText}>
              Already have an account? <Text style={styles.loginLinkHighlight}>Sign In</Text>
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </View>

      <Modal
        visible={showDepartmentModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDepartmentModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Department</Text>
              <TouchableOpacity onPress={() => setShowDepartmentModal(false)}>
                <Icon name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={departments}
              keyExtractor={(item) => item.id.toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    updateFormData('department', item.id);
                    setShowDepartmentModal(false);
                  }}
                >
                  <Text style={styles.modalItemText}>{item.name}</Text>
                  {formData.department === item.id && (
                    <Icon name="check" size={20} color="#007AFF" />
                  )}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
          </ScrollView>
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
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  logoContainer: {
    marginBottom: 20,
  },
  logoGradient: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 12,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  subtitle: {
    fontSize: 18,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  form: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    marginHorizontal: 20,
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
    marginBottom: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 8,
    marginLeft: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E0E0E0',
    borderRadius: 16,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 4,
    minHeight: 56,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  inputContainerFocused: {
    borderColor: '#1976D2',
    backgroundColor: '#F3F8FF',
    shadowColor: '#1976D2',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  inputIconContainer: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#1A1A1A',
    paddingVertical: 16,
    paddingRight: 16,
    fontWeight: '500',
  },
  passwordInput: {
    paddingRight: 48,
  },
  eyeIcon: {
    position: 'absolute',
    right: 16,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
  },
  inputError: {
    borderColor: '#F44336',
    backgroundColor: '#FFEBEE',
  },
  pickerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E0E0E0',
    borderRadius: 16,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 4,
    minHeight: 56,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  pickerText: {
    fontSize: 16,
    color: '#1A1A1A',
    flex: 1,
    paddingVertical: 16,
    paddingRight: 16,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    width: '90%',
    maxHeight: '70%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 16,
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
    color: '#1A1A1A',
  },
  modalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F5',
  },
  modalItemText: {
    fontSize: 16,
    color: '#1A1A1A',
    fontWeight: '500',
  },
  errorText: {
    color: '#F44336',
    fontSize: 14,
    marginTop: 6,
    marginLeft: 4,
    fontWeight: '500',
  },
  submitButton: {
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 12,
    shadowColor: '#1976D2',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  submitButtonDisabled: {
    shadowOpacity: 0.1,
    elevation: 2,
  },
  submitButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 24,
  },
  submitButtonIcon: {
    marginRight: 8,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  loginLink: {
    marginTop: 24,
    alignItems: 'center',
    paddingVertical: 12,
  },
  loginLinkText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    fontWeight: '500',
  },
  loginLinkHighlight: {
    color: '#1976D2',
    fontWeight: '700',
  },
});

export default StudentRegistration;