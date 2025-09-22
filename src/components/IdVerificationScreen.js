import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ActivityIndicator, Alert, Platform, Animated, Dimensions } from 'react-native';
import { MaterialIcons as Icon } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import api from '../config/api';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const IdVerificationScreen = ({ navigation }) => {
  const { userData, markVerified, refreshVerificationStatus } = useAuth();
  const [image, setImage] = useState(null); // {uri, width, height}
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // {success, student_data, error, matched}
  const [showSuccess, setShowSuccess] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState(null); // null, 'loading', 'verified', 'not_verified'
  const [isAlreadyVerified, setIsAlreadyVerified] = useState(false);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const checkmarkScale = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Check verification status on component mount
  useEffect(() => {
    checkVerificationStatus();
  }, []);

  const checkVerificationStatus = async () => {
    if (!userData?.student_id) return;
    
    setVerificationStatus('loading');
    try {
      const { data } = await api.get('/api/verification-status/');
      if (data.is_verified) {
        setIsAlreadyVerified(true);
        setVerificationStatus('verified');
        setShowSuccess(true);
        setResult({
          success: true,
          matched: true,
          student: {
            full_name: userData.full_name || userData.name,
            student_id: userData.student_id
          }
        });
      } else {
        setVerificationStatus('not_verified');
      }
    } catch (error) {
      console.error('Failed to check verification status:', error);
      setVerificationStatus('not_verified');
    }
  };

  // Animation effects
  useEffect(() => {
    if (showSuccess) {
      // Reset animations
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.8);
      slideAnim.setValue(50);
      checkmarkScale.setValue(0);
      
      // Start success animation sequence
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Animate checkmark after main animation
        Animated.spring(checkmarkScale, {
          toValue: 1,
          tension: 150,
          friction: 6,
          useNativeDriver: true,
        }).start();
        
        // Start pulse animation
        const pulse = () => {
          Animated.sequence([
            Animated.timing(pulseAnim, {
              toValue: 1.05,
              duration: 1000,
              useNativeDriver: true,
            }),
            Animated.timing(pulseAnim, {
              toValue: 1,
              duration: 1000,
              useNativeDriver: true,
            }),
          ]).start(() => pulse());
        };
        pulse();
      });
    }
  }, [showSuccess]);

  // Enhance image for better barcode readability: normalize orientation and resize to optimal width
  const enhanceImageForBarcode = async (asset) => {
    try {
      // Determine target width: upscale small images moderately, downscale overly large images
      const srcW = asset?.width || 0;
      const srcH = asset?.height || 0;
      const maxTarget = 1800; // cap to prevent huge payload
      const minTarget = 1000; // ensure enough detail for 1D barcodes
      let targetW = srcW;
      if (srcW && srcH) {
        if (srcW < minTarget && srcH < minTarget) {
          // Upscale smaller images moderately
          targetW = Math.max(minTarget, Math.min(maxTarget, Math.round(srcW * 1.5)));
        } else if (srcW > maxTarget || srcH > maxTarget) {
          // Downscale very large images to a reasonable size
          targetW = Math.min(maxTarget, srcW);
        }
      } else {
        // Fallback when dimensions are missing
        targetW = 1400;
      }

      const actions = [];
      if (targetW && srcW && targetW !== srcW) {
        actions.push({ resize: { width: targetW } });
      }
      // Rotate by 0 to force orientation normalization on iOS/Android
      actions.push({ rotate: 0 });

      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        actions,
        { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG }
      );

      // Preserve width/height if available from result
      return {
        uri: manipulated.uri,
        width: manipulated.width || asset.width,
        height: manipulated.height || asset.height,
      };
    } catch (e) {
      // If manipulation fails, return original asset
      return asset;
    }
  };

  const pickImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Permission required', 'Media library permission is needed to select an image.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.9,
        exif: true,
      });
      if (!res.canceled && res.assets?.length) {
        setImage(res.assets[0]);
        setResult(null);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to open image picker.');
    }
  };

  const takePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Permission required', 'Camera permission is needed to capture an image.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.9,
        exif: true,
      });
      if (!res.canceled && res.assets?.length) {
        setImage(res.assets[0]);
        setResult(null);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to open camera.');
    }
  };

  const createFormData = async (asset) => {
    if (Platform.OS === 'web') {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      return { blob, name: 'barcode.jpg' };
    }
    return { uri: asset.uri, name: 'barcode.jpg', type: 'image/jpeg' };
  };

  const verify = async () => {
    if (!image) {
      Alert.alert('No image', 'Please select or capture an image first.');
      return;
    }

    // Prevent re-verification if already verified
    if (isAlreadyVerified) {
      Alert.alert('Already Verified', 'Your student ID has already been successfully verified.');
      return;
    }

    setLoading(true);
    try {
      // Preprocess image on-device to improve barcode detection reliability
      const preparedAsset = Platform.OS === 'web' ? image : await enhanceImageForBarcode(image);

      const form = new FormData();
      if (Platform.OS === 'web') {
        const { blob, name } = await createFormData(preparedAsset);
        form.append('image', blob, name);
      } else {
        const file = await createFormData(preparedAsset);
        form.append('image', file);
      }

      // Let the browser/axios set the correct multipart boundary automatically
      // Don't set Content-Type manually for FormData - let browser handle it
      const config = {
        timeout: 30000, // 30 seconds timeout
      };
      
      // For web platform, let browser set Content-Type with boundary
      if (Platform.OS !== 'web') {
        config.headers = {
          'Content-Type': 'multipart/form-data',
        };
      }
      
      // Use enhanced verification endpoint that stores verification status
      const { data } = await api.post('/api/enhanced-verify-barcode/', form, config);

      const scannedId = data?.student?.student_id;
      const myId = userData?.student_id;
      const matched = Boolean(data?.success && scannedId && myId && String(scannedId) === String(myId));
      
      console.log('Verification result:', { success: data?.success, scannedId, myId, matched });

      setResult({ ...data, matched });
      
      // Show success animation if matched
      if (matched) {
        try {
          await markVerified();
          // Refresh verification status in AuthContext
          await refreshVerificationStatus();
          setIsAlreadyVerified(true);
          setVerificationStatus('verified');
        } catch (e) {
          console.warn('Failed to store verification status:', e?.message || e);
        }
        setShowSuccess(true);
      }
    } catch (err) {
      console.error('Barcode verification error:', err);
      let errorMessage = 'Network or server error';
      
      if (err.response) {
        // Server responded with error status
        errorMessage = err.response.data?.error || `Server error: ${err.response.status}`;
      } else if (err.request) {
        // Request was made but no response received
        errorMessage = 'No response from server. Please check your connection.';
      } else if (err.code === 'ECONNABORTED') {
        // Request timeout
        errorMessage = 'Request timeout. Please try again.';
      } else {
        // Something else happened
        errorMessage = err.message || 'Unknown error occurred';
      }
      
      setResult({ success: false, student_data: null, error: errorMessage, matched: false });
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setImage(null);
    setResult(null);
    setShowSuccess(false);
    // Reset animations
    fadeAnim.setValue(0);
    scaleAnim.setValue(0.8);
    slideAnim.setValue(50);
    checkmarkScale.setValue(0);
    pulseAnim.setValue(1);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" size={24} color="#2E7D32" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>ID Verification</Text>
      </View>

      <View style={styles.content}>
        {/* Verification Status Banner */}
        {verificationStatus === 'loading' && (
          <View style={styles.statusBanner}>
            <ActivityIndicator size="small" color="#2E7D32" />
            <Text style={styles.statusText}>Checking verification status...</Text>
          </View>
        )}
        
        {isAlreadyVerified && (
          <View style={[styles.statusBanner, styles.verifiedBanner]}>
            <Icon name="verified-user" size={20} color="#059669" />
            <Text style={styles.verifiedStatusText}>Student ID successfully verified</Text>
          </View>
        )}

        <View style={styles.previewCard}>
          {image ? (
            <Image source={{ uri: image.uri }} style={styles.preview} resizeMode="cover" />
          ) : (
            <View style={styles.placeholder}>
              <Icon name="qr-code-scanner" size={64} color="#9CA3AF" />
              <Text style={styles.placeholderText}>Select or capture your Student ID</Text>
            </View>
          )}
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity style={styles.actionBtn} onPress={pickImage}>
            <Icon name="photo-library" size={20} color="#fff" />
            <Text style={styles.actionText}>Gallery</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.cameraBtn]} onPress={takePhoto}>
            <Icon name="photo-camera" size={20} color="#fff" />
            <Text style={styles.actionText}>Camera</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={[styles.verifyBtn, (!image || loading) && styles.btnDisabled]} onPress={verify} disabled={!image || loading}>
          {loading ? <ActivityIndicator color="#fff" /> : (
            <>
              <Icon name="verified" size={20} color="#fff" />
              <Text style={styles.verifyText}>Verify</Text>
            </>
          )}
        </TouchableOpacity>

        {result && (
          <>
            {result.matched && showSuccess ? (
              // Professional Success Animation
              <Animated.View style={[
                styles.successContainer,
                {
                  opacity: fadeAnim,
                  transform: [
                    { scale: Animated.multiply(scaleAnim, pulseAnim) },
                    { translateY: slideAnim }
                  ]
                }
              ]}>
                <View style={styles.successCard}>
                  <Animated.View style={[
                    styles.checkmarkContainer,
                    { transform: [{ scale: checkmarkScale }] }
                  ]}>
                    <View style={styles.checkmarkCircle}>
                      <Icon name="check" size={40} color="#fff" />
                    </View>
                  </Animated.View>
                  
                  <Text style={styles.successTitle}>University Student ID</Text>
                  <Text style={styles.successSubtitle}>Verified Successfully</Text>
                  
                  <View style={styles.verifiedBadge}>
                    <Icon name="verified-user" size={20} color="#059669" />
                    <Text style={styles.verifiedText}>AUTHENTICATED</Text>
                  </View>
                  
                  <View style={styles.studentInfo}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Student Name</Text>
                      <Text style={styles.infoValue}>{result.student?.full_name}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Registration ID</Text>
                      <Text style={styles.infoValue}>{result.student?.student_id}</Text>
                    </View>
                  </View>
                  
                  <TouchableOpacity style={styles.continueBtn} onPress={reset}>
                    <Text style={styles.continueBtnText}>Verify Another ID</Text>
                    <Icon name="refresh" size={18} color="#fff" />
                  </TouchableOpacity>
                </View>
              </Animated.View>
            ) : (
              // Regular result display for failures
              <View style={[styles.resultCard, result.matched ? styles.resultSuccess : styles.resultFail]}>
                <View style={styles.resultHeader}>
                  <Icon name={result.matched ? 'check-circle' : 'error'} size={28} color={result.matched ? '#059669' : '#dc2626'} />
                  <Text style={[styles.resultTitle, { color: result.matched ? '#059669' : '#dc2626' }]}>
                    {result.matched ? 'Verified' : 'Verification Failed'}
                  </Text>
                </View>
                {result.student && (
                  <View style={styles.resultBody}>
                    <Text style={styles.resultField}>Name: <Text style={styles.resultValue}>{result.student.full_name}</Text></Text>
                    <Text style={styles.resultField}>Scanned ID: <Text style={styles.resultValue}>{result.student.student_id}</Text></Text>
                    {userData?.student_id && (
                      <Text style={styles.resultField}>Your ID: <Text style={styles.resultValue}>{userData.student_id}</Text></Text>
                    )}
                  </View>
                )}
                {result.decoded_data && (
                  <View style={styles.debugInfo}>
                    <Text style={styles.debugTitle}>Decoded Data:</Text>
                    <Text style={styles.debugText}>Type: {result.barcode_type || 'Unknown'}</Text>
                    <Text style={styles.debugText}>Data: "{result.decoded_data}"</Text>
                  </View>
                )}
                {result.error && <Text style={styles.errorText}>{result.error}</Text>}
                <TouchableOpacity style={styles.retryBtn} onPress={reset}>
                  <Text style={styles.retryText}>Try Again</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    paddingHorizontal: 20, 
    paddingTop: 50, 
    paddingBottom: 20, 
    backgroundColor: '#fff', 
    borderBottomWidth: 1, 
    borderBottomColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  backButton: { 
    padding: 8, 
    marginRight: 16,
    borderRadius: 20,
    backgroundColor: '#f3f4f6',
  },
  headerTitle: { 
    fontSize: 22, 
    fontWeight: '700', 
    color: '#111827',
    letterSpacing: 0.5,
  },
  content: { flex: 1, padding: 20 },
  previewCard: { 
    height: 240, 
    borderRadius: 20, 
    borderWidth: 2, 
    borderColor: '#e5e7eb', 
    overflow: 'hidden', 
    backgroundColor: '#fff', 
    justifyContent: 'center', 
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  preview: { width: '100%', height: '100%' },
  placeholder: { alignItems: 'center', padding: 20 },
  placeholderText: { 
    marginTop: 12, 
    color: '#6b7280', 
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
  actionsRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    marginTop: 20,
    gap: 12,
  },
  actionBtn: { 
    flex: 1, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    backgroundColor: '#2E7D32', 
    paddingVertical: 16, 
    borderRadius: 16,
    shadowColor: '#2E7D32',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  cameraBtn: { 
    backgroundColor: '#2563eb',
    shadowColor: '#2563eb',
  },
  actionText: { 
    color: '#fff', 
    marginLeft: 8, 
    fontWeight: '700',
    fontSize: 16,
  },
  verifyBtn: { 
    marginTop: 20, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    backgroundColor: '#c44d2d', 
    paddingVertical: 18, 
    borderRadius: 16,
    shadowColor: '#c44d2d',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  btnDisabled: { opacity: 0.6 },
  verifyText: { 
    color: '#fff', 
    fontWeight: '700', 
    marginLeft: 8,
    fontSize: 18,
  },
  
  // Success Animation Styles
  successContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
  successCard: {
    width: width - 40,
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
    borderWidth: 2,
    borderColor: '#a7f3d0',
  },
  checkmarkContainer: {
    marginBottom: 24,
  },
  checkmarkCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  successSubtitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#059669',
    textAlign: 'center',
    marginBottom: 24,
    letterSpacing: 0.3,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  verifiedText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    letterSpacing: 1,
  },
  studentInfo: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  infoLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6b7280',
    letterSpacing: 0.3,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.3,
  },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 16,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  continueBtnText: {
    color: '#fff',
    fontWeight: '700',
    marginRight: 8,
    fontSize: 16,
  },
  
  // Regular Result Styles (for failures)
  resultCard: { 
    marginTop: 20, 
    padding: 20, 
    borderRadius: 20, 
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    backgroundColor: '#fff',
  },
  resultSuccess: { 
    borderColor: '#a7f3d0', 
    backgroundColor: '#ecfdf5',
    shadowColor: '#059669',
  },
  resultFail: { 
    borderColor: '#fecaca', 
    backgroundColor: '#fef2f2',
    shadowColor: '#dc2626',
  },
  resultHeader: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 12, 
    marginBottom: 16,
  },
  resultTitle: { 
    fontSize: 20, 
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  resultBody: { gap: 8 },
  resultField: { 
    color: '#374151',
    fontSize: 16,
  },
  resultValue: { 
    fontWeight: '700', 
    color: '#111827',
  },
  errorText: { 
    color: '#dc2626', 
    marginTop: 12,
    fontSize: 16,
    fontWeight: '500',
  },
  debugInfo: { 
    marginTop: 16, 
    padding: 16, 
    backgroundColor: '#f3f4f6', 
    borderRadius: 12, 
    borderLeftWidth: 4, 
    borderLeftColor: '#6b7280',
  },
  debugTitle: { 
    fontSize: 14, 
    fontWeight: '600', 
    color: '#374151', 
    marginBottom: 8,
  },
  debugText: { 
    fontSize: 12, 
    color: '#6b7280', 
    fontFamily: 'monospace',
    lineHeight: 16,
  },
  retryBtn: { 
    marginTop: 16, 
    alignSelf: 'flex-start', 
    paddingVertical: 12, 
    paddingHorizontal: 24, 
    borderRadius: 8,
    marginTop: 16 },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  
  // Status Banner Styles
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  verifiedBanner: {
    backgroundColor: '#ecfdf5',
    borderColor: '#059669',
  },
  statusText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  verifiedStatusText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#059669',
    fontWeight: '600',
  },
});

export default IdVerificationScreen;
