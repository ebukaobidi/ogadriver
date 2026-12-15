import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Image,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { authService } from '../../api/api';
import ForgotPasswordModal from '../../components/ForgotPasswordModal';

export default function HirerLoginScreen({ navigation, route }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [forgotVisible, setForgotVisible] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Missing Fields', 'Please enter your email or phone and password.');
      return;
    }
    setLoading(true);
    try {
      if (Platform.OS === 'web') {
        localStorage.setItem('active_user_mode', 'hirer');
      } else {
        await SecureStore.setItemAsync('active_user_mode', 'hirer');
      }
      const data = await authService.login({ email: email.trim(), password });
      if (route?.params?.onLogin) {
        route.params.onLogin(data.user);
      }
    } catch (error) {
      let msg = 'Invalid login credentials.';
      const resData = error.response?.data;
      if (typeof resData?.message === 'string' && resData.message.trim()) {
        msg = resData.message;
      } else if (resData?.errors && typeof resData.errors === 'object') {
        const list = Object.values(resData.errors).flat();
        if (list.length > 0 && typeof list[0] === 'string') msg = list[0];
      } else if (typeof resData === 'string' && resData.trim() && !resData.startsWith('<')) {
        msg = resData;
      } else if (typeof error.message === 'string' && error.message.trim()) {
        msg = error.message;
      }
      Alert.alert('Login Failed', String(msg));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#090d16' }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Logo Section */}
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <Image
              source={require('../../../assets/logo.png')}
              style={{ width: 200, height: 64 }}
              resizeMode="contain"
            />
            <Text style={{ fontSize: 30, fontWeight: '900', color: '#ffffff', marginTop: 12, letterSpacing: 2 }}>
              OgaDriver
            </Text>
            <Text style={{ color: '#00e588', fontWeight: '700', fontSize: 12, letterSpacing: 3, textTransform: 'uppercase', marginTop: 4 }}>
              Ride & Hire
            </Text>
          </View>

          {/* Welcome Text */}
          <View style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 24, fontWeight: '700', color: '#ffffff', marginBottom: 4 }}>
              Welcome back
            </Text>
            <Text style={{ color: '#94a3b8', fontSize: 14 }}>
              Book a ride or hire a verified driver.
            </Text>
          </View>

          {/* Input Forms */}
          <View style={{ marginBottom: 16 }}>
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: '#ffffff', fontSize: 14, marginBottom: 8, fontWeight: '500' }}>
                Email or Phone
              </Text>
              <TextInput
                style={{
                  backgroundColor: '#12192b',
                  borderColor: '#334155',
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 15,
                  color: '#ffffff',
                  fontSize: 16,
                }}
                placeholder="rider@ogadriver.ng"
                placeholderTextColor="#64748B"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={{ marginBottom: 8 }}>
              <Text style={{ color: '#ffffff', fontSize: 14, marginBottom: 8, fontWeight: '500' }}>
                Password
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: '#12192b',
                  borderColor: '#334155',
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                }}
              >
                <TextInput
                  style={{ flex: 1, paddingVertical: 15, color: '#ffffff', fontSize: 16 }}
                  placeholder="Enter your password"
                  placeholderTextColor="#64748B"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 8 }}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color="#94a3b8"
                  />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => setForgotVisible(true)}
              style={{ alignSelf: 'flex-end', paddingVertical: 4, marginTop: 4 }}
            >
              <Text style={{ color: '#00e588', fontSize: 13, fontWeight: '600' }}>Forgot password?</Text>
            </TouchableOpacity>
          </View>

          {/* Sign In Button */}
          <TouchableOpacity
            style={{
              backgroundColor: '#00e588',
              paddingVertical: 16,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              marginTop: 8,
              opacity: loading ? 0.7 : 1,
            }}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#090d16" />
            ) : (
              <Text style={{ color: '#090d16', fontWeight: '700', fontSize: 17 }}>Sign in</Text>
            )}
          </TouchableOpacity>

          {/* Register Link */}
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 32 }}>
            <Text style={{ color: '#94a3b8', fontSize: 14 }}>Don't have an account? </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                try {
                  navigation.navigate('Register');
                } catch (e) {
                  console.warn('Navigation error', e);
                }
              }}
            >
              <Text style={{ color: '#00e588', fontWeight: '700', fontSize: 14, textDecorationLine: 'underline' }}>
                Create an account
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ForgotPasswordModal visible={forgotVisible} onClose={() => setForgotVisible(false)} />
    </SafeAreaView>
  );
}
