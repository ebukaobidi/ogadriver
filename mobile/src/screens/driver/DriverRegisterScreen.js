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
  StyleSheet
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useCountry } from '../../context/CountryContext';
import { authService } from '../../api/api';
import OnboardingHeader from '../../components/OnboardingHeader';

export default function DriverRegisterScreen({ navigation, route }) {
  // Onboarding is intentionally ALWAYS light — calm, simple, and consistent
  // across all three steps regardless of the app's theme setting.
  const isDark = false;
  const { updateCountry } = useCountry();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState({ code: '+234', iso: 'NG', flag: '🇳🇬', name: 'Nigeria', currency: 'NGN' });
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const countries = [
    { code: '+234', iso: 'NG', flag: '🇳🇬', name: 'Nigeria', currency: 'NGN' },
    { code: '+233', iso: 'GH', flag: '🇬🇭', name: 'Ghana', currency: 'GHS' },
    { code: '+254', iso: 'KE', flag: '🇰🇪', name: 'Kenya', currency: 'KES' },
    { code: '+27', iso: 'ZA', flag: '🇿🇦', name: 'South Africa', currency: 'ZAR' },
    { code: '+44', iso: 'GB', flag: '🇬🇧', name: 'United Kingdom', currency: 'GBP' },
    { code: '+1', iso: 'US', flag: '🇺🇸', name: 'United States', currency: 'USD' },
  ];

  const colors = {
    screenBg: isDark ? '#090d16' : '#ffffff',
    cardBg: isDark ? '#121927' : '#f8fafc',
    cardBorder: isDark ? '#1e293b' : '#e2e8f0',
    titleText: isDark ? '#ffffff' : '#047857',
    primaryText: isDark ? '#ffffff' : '#0f172a',
    subText: isDark ? '#94a3b8' : '#64748b',
    brandGreen: isDark ? '#00e588' : '#059669',
    inputBg: isDark ? '#12192b' : '#ffffff',
    inputBorder: isDark ? '#1e293b' : '#cbd5e1',
    headerBtnBg: isDark ? '#0f172a' : '#f1f5f9',
    headerBtnBorder: isDark ? '#1e293b' : '#e2e8f0',
  };

  const handleRegister = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter your full legal name as it appears on your ID.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Please provide a valid email address.');
      return;
    }
    if (!phone.trim() || phone.length < 8) {
      Alert.alert('Invalid Phone', 'Please provide a valid phone number.');
      return;
    }
    if (!password || password.length < 6) {
      Alert.alert('Security Notice', 'Please create a secure password (at least 6 characters).');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'The passwords you entered do not match.');
      return;
    }
    if (!agreedToTerms) {
      Alert.alert('Terms Required', 'Please accept the Driver Partner Code of Conduct to proceed.');
      return;
    }

    try {
      setLoading(true);
      if (updateCountry) {
        await updateCountry(selectedCountry.name || selectedCountry.code).catch(() => {});
      }
      const payload = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: `${selectedCountry.code}${phone.trim().replace(/^0+/, '')}`,
        password,
        role: 'driver',
        country: selectedCountry?.iso || 'NG',
        currency: selectedCountry?.currency || 'NGN',
        referral_code: referralCode.trim() || null,
      };

      const res = await authService.register(payload);

      navigation.navigate('DriverStatus', {
        registeredUser: res?.user || payload,
        onLogin: route?.params?.onLogin
      });
    } catch (error) {
      console.error('Registration Error:', error);
      let errMsg = 'Could not create your account. Please check your details.';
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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.screenBg }}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined} 
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 48 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Aligned onboarding header: back to Sign In + step progress */}
          <OnboardingHeader
            step={1}
            title="Create your account"
            subtitle="Drive & earn on your terms"
            onBack={() => navigation.navigate('Login')}
          />

          {/* Logo Section */}
          <View style={{ alignItems: 'center', marginBottom: 24, marginTop: 8 }}>
            <Image
              source={require('../../../assets/logo.png')}
              style={{ width: 180, height: 55 }}
              resizeMode="contain"
            />
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.brandGreen, textTransform: 'uppercase', letterSpacing: 3, marginTop: 6 }}>
              Driver Partner
            </Text>
          </View>

          {/* Welcome Text — short and calm; the header already shows the step */}
          <View style={{ marginBottom: 20 }}>
            <Text style={{ color: colors.subText, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
              Takes about 3 minutes. Drive, earn on scheduled hires, and keep 100% of your earnings with 0% platform commission.
            </Text>
          </View>

          {/* Input Forms Card */}
          <View 
            style={{
              backgroundColor: colors.cardBg,
              borderColor: colors.cardBorder,
              borderWidth: 1,
              borderRadius: 24,
              padding: 20,
              marginBottom: 24
            }}
          >
            {/* Full Legal Name */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: colors.primaryText, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Full Legal Name (as on Driver's License)
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                  color: colors.primaryText,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: '600'
                }}
                placeholder="e.g. Chukwuemeka Babatunde Obi"
                placeholderTextColor={colors.subText}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>

            {/* Email Address */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: colors.primaryText, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Email Address
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                  color: colors.primaryText,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: '600'
                }}
                placeholder="driver@ogadriver.ng"
                placeholderTextColor={colors.subText}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            {/* Phone Input with Country Code Dropdown */}
            <View style={{ marginBottom: 16, position: 'relative', zIndex: 50 }}>
              <Text style={{ color: colors.primaryText, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Phone Number
              </Text>
              <View 
                style={{
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 4,
                  flexDirection: 'row',
                  alignItems: 'center'
                }}
              >
                <TouchableOpacity 
                  style={{
                    backgroundColor: isDark ? '#1e293b' : '#e2e8f0',
                    borderColor: colors.inputBorder,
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
                  <Text style={{ color: colors.primaryText, fontWeight: '700', fontSize: 13 }}>{selectedCountry.code}</Text>
                  <Ionicons name="chevron-down" size={12} color={colors.subText} style={{ marginLeft: 4 }} />
                </TouchableOpacity>

                <TextInput
                  style={{
                    color: colors.primaryText,
                    flex: 1,
                    fontSize: 15,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    fontWeight: '600'
                  }}
                  placeholder="800 000 0000"
                  placeholderTextColor={colors.subText}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
              </View>

              {/* Country Picker Dropdown */}
              {showCountryPicker && (
                <View 
                  style={{
                    backgroundColor: colors.cardBg,
                    borderColor: colors.cardBorder,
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
                        borderBottomColor: colors.cardBorder,
                        borderBottomWidth: index !== countries.length - 1 ? 1 : 0
                      }}
                      onPress={() => {
                        setSelectedCountry(country);
                        setShowCountryPicker(false);
                      }}
                    >
                      <Text style={{ fontSize: 18, marginRight: 10 }}>{country.flag}</Text>
                      <Text style={{ color: colors.primaryText, fontWeight: '500', fontSize: 13, flex: 1 }}>{country.name}</Text>
                      <Text style={{ color: colors.subText, fontSize: 12, fontWeight: '700' }}>{country.code}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* Password */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: colors.primaryText, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Password
              </Text>
              <View 
                style={{
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  flexDirection: 'row',
                  alignItems: 'center'
                }}
              >
                <TextInput
                  style={{ color: colors.primaryText, flex: 1, paddingVertical: 14, fontSize: 15, fontWeight: '600' }}
                  placeholder="Min. 6 characters"
                  placeholderTextColor={colors.subText}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 4 }}>
                  <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={18} color={colors.subText} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirm Password */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: colors.primaryText, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Confirm Password
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                  color: colors.primaryText,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: '600'
                }}
                placeholder="Re-enter your password"
                placeholderTextColor={colors.subText}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
              />
            </View>

            {/* Referral Code (Optional) */}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ color: colors.primaryText, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
                Referral Code (Optional)
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                  color: colors.primaryText,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: '600'
                }}
                placeholder="e.g. OGA-1234"
                placeholderTextColor={colors.subText}
                value={referralCode}
                onChangeText={setReferralCode}
                autoCapitalize="characters"
              />
            </View>

            {/* Terms Checkbox */}
            <TouchableOpacity 
              onPress={() => setAgreedToTerms(!agreedToTerms)}
              style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 6 }}
              activeOpacity={0.8}
            >
              <View 
                style={{
                  backgroundColor: agreedToTerms ? colors.brandGreen : 'transparent',
                  borderColor: agreedToTerms ? colors.brandGreen : colors.cardBorder,
                  borderWidth: 1.5,
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 10
                }}
              >
                {agreedToTerms && <Ionicons name="checkmark" size={15} color="#090d16" />}
              </View>
              <Text style={{ color: colors.subText, fontSize: 12, flex: 1, lineHeight: 18 }}>
                I agree to the <Text style={{ color: colors.brandGreen, fontWeight: '700' }}>OgaDriver Partner Terms</Text> & Code of Conduct.
              </Text>
            </TouchableOpacity>
          </View>

          {/* Action Buttons */}
          <TouchableOpacity
            style={{
              backgroundColor: colors.brandGreen,
              paddingVertical: 16,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: colors.brandGreen,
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
              <Text style={{ color: '#090d16', fontWeight: '900', fontSize: 15, textTransform: 'uppercase', letterSpacing: 1 }}>
                Continue to Vehicle & Profile Setup →
              </Text>
            )}
          </TouchableOpacity>

          {/* Already have an account */}
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 24 }}>
            <Text style={{ color: colors.subText, fontSize: 14 }}>Already a verified driver? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={{ color: colors.brandGreen, fontWeight: '800', fontSize: 14, textDecorationLine: 'underline' }}>
                Sign in
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
