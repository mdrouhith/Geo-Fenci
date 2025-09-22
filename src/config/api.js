// HTTP রিকুয়েস্ট পাঠানোর জন্য axios লাইব্রেরি ইমপোর্ট করা হচ্ছে
import axios from 'axios';
// React Native এর Platform API ইমপোর্ট করা হচ্ছে যা দিয়ে বুঝা যায় কোন প্ল্যাটফর্মে অ্যাপ চলছে
import { Platform } from 'react-native';
// Expo এর কনফিগারেশন ডেটা পাওয়ার জন্য Constants ইমপোর্ট করা হচ্ছে
import Constants from 'expo-constants';
// ডিভাইসে ডেটা সেভ করার জন্য AsyncStorage ইমপোর্ট করা হচ্ছে
import AsyncStorage from '@react-native-async-storage/async-storage';

// API এর বেস URL নির্ধারণ করার ফাংশন
function resolveApiBaseUrl() {
  // Expo কনফিগারেশন অবজেক্ট পাওয়া
  const cfg = Constants?.expoConfig || {};
  // অতিরিক্ত কনফিগারেশন ডেটা পাওয়া
  const extra = cfg?.extra || {};

  // যদি ব্রাউজারে চলছে এবং window.location আছে
  if (typeof window !== 'undefined' && window.location) {
    try {
      // বর্তমান URL থেকে হোস্ট নাম বের করা
      const url = new URL(window.location.href);
      const host = url.hostname || 'localhost';
      // যদি localhost বা 127.0.0.1 হয় তাহলে localhost:8000 রিটার্ন করা
      if (host === 'localhost' || host === '127.0.0.1') return 'http://localhost:8000';
      // অন্যথায় হোস্ট নামের সাথে :8000 পোর্ট যোগ করা
      return `http://${host}:8000`;
    } catch (e) {
      // কোনো এরর হলে ডিফল্ট localhost:8000 রিটার্ন করা
      return 'http://localhost:8000';
    }
  }

  // যদি ওয়েব প্ল্যাটফর্মে চলছে
  if (Platform.OS === 'web') {
    return 'http://localhost:8000';
  }

  // যদি কনফিগে apiBaseUrl সেট করা থাকে
  if (extra.apiBaseUrl) {
    return extra.apiBaseUrl;
  }

  // Android এমুলেটরের জন্য বিশেষ হোস্টনেম
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }

  // সব শেষে ডিফল্ট localhost:8000 রিটার্ন করা
  return 'http://localhost:8000';
}

// API বেস URL এক্সপোর্ট করা যা অন্য ফাইলে ব্যবহার করা যাবে
export const API_BASE_URL = resolveApiBaseUrl();

// axios এর একটি ইনস্ট্যান্স তৈরি করা যাতে বেস URL সেট করা আছে
const api = axios.create({ baseURL: API_BASE_URL });

// প্রতিটি রিকুয়েস্টের আগে চালানোর জন্য ইন্রারসেপ্টর সেট করা
api.interceptors.request.use(async (config) => {
  try {
    // AsyncStorage থেকে access_token পাওয়ার চেষ্টা করা
    const token = await AsyncStorage.getItem('access_token');

    // যেসব রুট পাবলিক (Authorization দরকার নেই)
    const urlPath = (config?.url || '').toString();
    const publicPaths = [
      '/api/login/',
      '/api/register/',
      '/api/departments/',
      '/api/password-reset/',
      '/api/password-reset-confirm/'
    ];
    const isPublic = publicPaths.some(p => urlPath.startsWith(p) || urlPath.includes(p));

    // হেডার অবজেক্ট নিশ্চিত করা
    config.headers = config.headers || {};

    // শুধুমাত্র ভ্যালিড JWT থাকলে এবং পাবলিক রুট না হলে Authorization যোগ করা হবে
    const isLikelyJwt = typeof token === 'string' && token.split('.').length === 3;
    if (!isPublic && isLikelyJwt) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      if (config.headers.Authorization) delete config.headers.Authorization;
    }

    // JSON রেসপন্স আশা করি
    if (!config.headers['Accept']) {
      config.headers['Accept'] = 'application/json';
    }
  } catch {}
  // কনফিগারেশন রিটার্ন করা
  return config;
});

// api অবজেক্সপ্রার্কার এক্সপোর্ট করা যা অন্য ফাইলে ব্যবহার করা যাবে
export default api;