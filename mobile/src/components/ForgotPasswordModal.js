import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/api';

/**
 * Password reset flow backed by POST /forgot-password (email 6-digit code)
 * and POST /reset-password (code + new password). Self-contained modal so
 * both driver and hirer login screens can open it without a new route.
 */
export default function ForgotPasswordModal({ visible, onClose }) {
  const [step, setStep] = useState('email'); // email | reset | done
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');

  const resetAll = () => {
    setStep('email');
    setEmail('');
    setCode('');
    setPassword('');
    setPasswordConfirmation('');
    setShowPassword(false);
    setLoading(false);
    setInfo('');
    setError('');
  };

  const handleClose = () => {
    onClose?.();
    // Let the close animation finish before clearing fields
    setTimeout(resetAll, 300);
  };

  const handleSendCode = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter the email address on your account.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/forgot-password', { email: cleanEmail }, { timeout: 15000 });
      setInfo(res?.data?.message || 'Reset code sent. Check your email.');
      setStep('reset');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not send reset code. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (code.replace(/\D/g, '').length !== 6) {
      setError('Enter the 6-digit code sent to your email.');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.post(
        '/reset-password',
        {
          email: email.trim().toLowerCase(),
          code: code.replace(/\D/g, ''),
          password,
          password_confirmation: passwordConfirmation,
        },
        { timeout: 15000 }
      );
      setInfo(res?.data?.message || 'Password reset successfully. You can now sign in.');
      setStep('done');
    } catch (e) {
      setError(e.response?.data?.message || 'Password reset failed. Check the code and try again.');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    backgroundColor: '#12192b',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#ffffff',
    fontSize: 16,
    marginBottom: 12,
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={handleClose} />
        <View
          style={{
            backgroundColor: '#0d1424',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingHorizontal: 24,
            paddingTop: 20,
            paddingBottom: 32,
            maxHeight: '92%',
          }}
        >
          <View style={{ alignItems: 'center', marginBottom: 16 }}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: '#334155', marginBottom: 16 }} />
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: 'rgba(0,229,136,0.12)',
                borderWidth: 1.5,
                borderColor: '#00e588',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <Ionicons
                name={step === 'done' ? 'checkmark-circle-outline' : 'lock-closed-outline'}
                size={28}
                color="#00e588"
              />
            </View>
            <Text style={{ color: '#ffffff', fontSize: 20, fontWeight: '800' }}>
              {step === 'email' && 'Reset Password'}
              {step === 'reset' && 'Enter Reset Code'}
              {step === 'done' && 'All Set!'}
            </Text>
            <Text style={{ color: '#94a3b8', fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 18 }}>
              {step === 'email' && "Enter your account email and we'll send you a 6-digit reset code."}
              {step === 'reset' && `Type the code we sent to ${email.trim()} and choose a new password.`}
              {step === 'done' && 'Your password has been changed. Sign in with your new password.'}
            </Text>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {!!error && (
              <View
                style={{
                  backgroundColor: 'rgba(239,68,68,0.12)',
                  borderColor: 'rgba(239,68,68,0.4)',
                  borderWidth: 1,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  marginBottom: 12,
                }}
              >
                <Text style={{ color: '#f87171', fontSize: 13 }}>{error}</Text>
              </View>
            )}

            {step === 'email' && (
              <>
                <TextInput
                  style={inputStyle}
                  placeholder="you@example.com"
                  placeholderTextColor="#64748B"
                  value={email}
                  onChangeText={(t) => { setEmail(t); setError(''); }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                />
                <TouchableOpacity
                  style={{
                    backgroundColor: '#00e588',
                    paddingVertical: 15,
                    borderRadius: 12,
                    alignItems: 'center',
                    opacity: loading ? 0.7 : 1,
                  }}
                  onPress={handleSendCode}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator color="#090d16" />
                  ) : (
                    <Text style={{ color: '#090d16', fontWeight: '800', fontSize: 15 }}>Send Reset Code</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {step === 'reset' && (
              <>
                <TextInput
                  style={[inputStyle, { letterSpacing: 8, textAlign: 'center', fontSize: 20, fontWeight: '800' }]}
                  placeholder="••••••"
                  placeholderTextColor="#475569"
                  value={code}
                  onChangeText={(t) => { setCode(t.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: '#12192b',
                    borderColor: '#334155',
                    borderWidth: 1,
                    borderRadius: 12,
                    paddingHorizontal: 16,
                    marginBottom: 12,
                  }}
                >
                  <TextInput
                    style={{ flex: 1, paddingVertical: 14, color: '#ffffff', fontSize: 16 }}
                    placeholder="New password"
                    placeholderTextColor="#64748B"
                    value={password}
                    onChangeText={(t) => { setPassword(t); setError(''); }}
                    secureTextEntry={!showPassword}
                    autoComplete="password-new"
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 8 }}>
                    <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#94a3b8" />
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={inputStyle}
                  placeholder="Confirm new password"
                  placeholderTextColor="#64748B"
                  value={passwordConfirmation}
                  onChangeText={(t) => { setPasswordConfirmation(t); setError(''); }}
                  secureTextEntry={!showPassword}
                  autoComplete="password-new"
                />
                <TouchableOpacity
                  style={{
                    backgroundColor: '#00e588',
                    paddingVertical: 15,
                    borderRadius: 12,
                    alignItems: 'center',
                    opacity: loading ? 0.7 : 1,
                  }}
                  onPress={handleResetPassword}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator color="#090d16" />
                  ) : (
                    <Text style={{ color: '#090d16', fontWeight: '800', fontSize: 15 }}>Reset Password</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSendCode}
                  disabled={loading}
                  style={{ alignItems: 'center', marginTop: 14 }}
                >
                  <Text style={{ color: '#94a3b8', fontSize: 13 }}>
                    Didn't get it? <Text style={{ color: '#00e588', fontWeight: '700' }}>Resend code</Text>
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {step === 'done' && (
              <TouchableOpacity
                style={{
                  backgroundColor: '#00e588',
                  paddingVertical: 15,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
                onPress={handleClose}
                activeOpacity={0.8}
              >
                <Text style={{ color: '#090d16', fontWeight: '800', fontSize: 15 }}>Back to Sign In</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
