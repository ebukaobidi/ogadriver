import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { authService } from '../../api/api';
import { useCountry } from '../../context/CountryContext';

export default function HirerRegisterScreen({ navigation, route }) {
  const { updateCountry } = useCountry();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState({
    code: '+234',
    iso: 'NG',
    flag: '🇳🇬',
    name: 'Nigeria',
    currency: 'NGN',
  });

  const countries = [
    { code: '+234', iso: 'NG', flag: '🇳🇬', name: 'Nigeria', currency: 'NGN' },
    { code: '+233', iso: 'GH', flag: '🇬🇭', name: 'Ghana', currency: 'GHS' },
    { code: '+254', iso: 'KE', flag: '🇰🇪', name: 'Kenya', currency: 'KES' },
    { code: '+27', iso: 'ZA', flag: '🇿🇦', name: 'South Africa', currency: 'ZAR' },
    { code: '+44', iso: 'GB', flag: '🇬🇧', name: 'United Kingdom', currency: 'GBP' },
    { code: '+1', iso: 'US', flag: '🇺🇸', name: 'United States', currency: 'USD' },
  ];

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !phone.trim() || !password) {
      Alert.alert('Missing Details', 'Please fill in your name, email, phone number, and password.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);
      if (updateCountry) {
        await updateCountry(selectedCountry.iso || selectedCountry.name).catch(() => {});
      }
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.setItem('active_user_mode', 'hirer');
      } else {
        await SecureStore.setItemAsync('active_user_mode', 'hirer').catch(() => {});
      }

      const formattedPhone = `${selectedCountry.code}${phone.trim().replace(/^0+/, '')}`;
      const res = await authService.register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: formattedPhone,
        password,
        role: 'hirer',
        country: selectedCountry?.iso || 'NG',
        currency: selectedCountry?.currency || 'NGN',
        referral_code: referralCode.trim() || undefined,
      });

      if (res?.user && route.params?.onLogin) {
        route.params.onLogin(res.user);
      } else {
        const loginData = await authService.login({ email: email.trim().toLowerCase(), password });
        if (route.params?.onLogin) {
          route.params.onLogin(loginData.user);
        }
      }
    } catch (error) {
      let errMsg = 'Could not create account. Please check your details.';
      const resData = error.response?.data;
      if (typeof resData?.message === 'string' && resData.message.trim()) {
        errMsg = resData.message;
      } else if (resData?.errors && typeof resData.errors === 'object') {
        const list = Object.values(resData.errors).flat();
        if (list.length > 0 && typeof list[0] === 'string') errMsg = list[0];
      } else if (typeof resData === 'string' && resData.trim() && !resData.startsWith('<')) {
        errMsg = resData;
      } else if (typeof error.message === 'string' && error.message.trim()) {
        errMsg = error.message;
      }
      Alert.alert('Registration Failed', String(errMsg));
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
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 48 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Navigation Row */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <TouchableOpacity 
              onPress={() => navigation.navigate('Login')}
              style={{
                backgroundColor: '#0f172a',
                borderColor: '#1e293b',
                borderWidth: 1,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 12,
                flexDirection: 'row',
                alignItems: 'center'
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={16} color="#ffffff" style={{ marginRight: 6 }} />
              <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '600' }}>Sign In</Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#00e588', marginRight: 6 }} />
              <Text style={{ color: '#00e588', fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 }}>
                Rider Sign Up
              </Text>
            </View>
          </View>

          {/* Logo Section */}
          <View style={{ alignItems: 'center', marginBottom: 24 }}>
            <Image
              source={require('../../../assets/logo.png')}
              style={{ width: 190, height: 60 }}
              resizeMode="contain"
            />
            <Text style={{ fontSize: 26, fontWeight: '900', color: '#ffffff', marginTop: 8, letterSpacing: 2 }}>
              OgaDriver
            </Text>
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#00e588', textTransform: 'uppercase', letterSpacing: 3, marginTop: 2 }}>
              RIDE & HIRE
            </Text>
          </View>

          {/* Welcome Text */}
          <View style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: '#ffffff' }}>
              Create account
            </Text>
            <Text style={{ color: '#94a3b8', fontSize: 13, marginTop: 4 }}>
              Book rides or hire verified drivers across Nigeria.
            </Text>
          </View>

          {/* Input Forms Card */}
          <View 
            style={{
              backgroundColor: '#121927',
              borderColor: '#1e293b',
              borderWidth: 1,
              borderRadius: 24,
              padding: 20,
              marginBottom: 24
            }}
          >
            {/* Full Name */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Full Name
              </Text>
              <TextInput
                style={{
                  backgroundColor: '#12192b',
                  borderColor: '#1e293b',
                  color: '#ffffff',
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: '600'
                }}
                placeholder="Chukwuemeka Obi"
                placeholderTextColor="#64748b"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>

            {/* Email Address */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Email Address
              </Text>
              <TextInput
                style={{
                  backgroundColor: '#12192b',
                  borderColor: '#1e293b',
                  color: '#ffffff',
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: '600'
                }}
                placeholder="rider@ogadriver.ng"
                placeholderTextColor="#64748b"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            {/* Phone Input with Country Code Dropdown */}
            <View style={{ marginBottom: 16, position: 'relative', zIndex: 50 }}>
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Phone Number
              </Text>
              <View 
                style={{
                  backgroundColor: '#12192b',
                  borderColor: '#1e293b',
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 4,
                  flexDirection: 'row',
                  alignItems: 'center'
                }}
              >
                <TouchableOpacity
                  style={{
                    backgroundColor: '#1e293b',
                    borderColor: '#334155',
                    borderWidth: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 8
                  }}
                  onPress={() => setShowCountryPicker(!showCountryPicker)}
                  activeOpacity={0.7}
                >
                  <Text style={{ fontSize: 16, marginRight: 4 }}>{selectedCountry.flag}</Text>
                  <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>{selectedCountry.code}</Text>
                  <Ionicons name="chevron-down" size={12} color="#94a3b8" style={{ marginLeft: 4 }} />
                </TouchableOpacity>

                <TextInput
                  style={{
                    color: '#ffffff',
                    flex: 1,
                    fontSize: 15,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    fontWeight: '600'
                  }}
                  placeholder="803 000 0000"
                  placeholderTextColor="#64748b"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
              </View>

              {showCountryPicker && (
                <View 
                  style={{
                    backgroundColor: '#1e293b',
                    borderColor: '#334155',
                    borderWidth: 1,
                    borderRadius: 16,
                    position: 'absolute',
                    top: 75,
                    left: 0,
                    width: 240,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.3,
                    shadowRadius: 8,
                    elevation: 10,
                    zIndex: 99
                  }}
                >
                  {countries.map((country, index) => (
                    <TouchableOpacity
                      key={country.code}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        borderBottomColor: '#334155',
                        borderBottomWidth: index !== countries.length - 1 ? 1 : 0
                      }}
                      onPress={() => {
                        setSelectedCountry(country);
                        setShowCountryPicker(false);
                      }}
                    >
                      <Text style={{ fontSize: 18, marginRight: 10 }}>{country.flag}</Text>
                      <Text style={{ color: '#ffffff', fontWeight: '500', fontSize: 13, flex: 1 }}>{country.name}</Text>
                      <Text style={{ color: '#94a3b8', fontSize: 12, fontWeight: '700' }}>{country.code}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* Password */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Password
              </Text>
              <View 
                style={{
                  backgroundColor: '#12192b',
                  borderColor: '#1e293b',
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  flexDirection: 'row',
                  alignItems: 'center'
                }}
              >
                <TextInput
                  style={{ color: '#ffffff', flex: 1, paddingVertical: 14, fontSize: 15, fontWeight: '600' }}
                  placeholder="Minimum 6 characters"
                  placeholderTextColor="#64748b"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 4 }}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color="#94a3b8"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Referral Code (Optional) */}
            <View>
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Referral Code (Optional)
              </Text>
              <TextInput
                style={{
                  backgroundColor: '#12192b',
                  borderColor: '#1e293b',
                  color: '#ffffff',
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: '600'
                }}
                placeholder="Optional code"
                placeholderTextColor="#64748b"
                value={referralCode}
                onChangeText={setReferralCode}
                autoCapitalize="characters"
              />
            </View>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={{
              backgroundColor: '#00e588',
              paddingVertical: 16,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#00e588',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 6,
              elevation: 4,
              opacity: loading ? 0.7 : 1
            }}
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#090d16" />
            ) : (
              <Text style={{ color: '#090d16', fontWeight: '900', fontSize: 16, textTransform: 'uppercase', letterSpacing: 1 }}>
                Create account
              </Text>
            )}
          </TouchableOpacity>

          {/* Login Link */}
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 24 }}>
            <Text style={{ color: '#94a3b8', fontSize: 14 }}>Already have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={{ color: '#00e588', fontWeight: '800', fontSize: 14, textDecorationLine: 'underline' }}>
                Sign in
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
