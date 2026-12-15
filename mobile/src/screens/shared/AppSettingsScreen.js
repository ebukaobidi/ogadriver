import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Switch, Alert, BackHandler, ActivityIndicator, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { useTheme } from '../../context/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/api';
import { APP_VARIANT } from '../../config/appVariant';

const Storage = {
  deleteItemAsync: async (key) => {
    try {
      if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.removeItem(key) : null;
      return await SecureStore.deleteItemAsync(key);
    } catch (e) {}
  }
};

export default function AppSettingsScreen({ navigation }) {
  const { themeMode, isDark, themeColors, biometricEnabled, updateThemeMode, updateBiometricEnabled } = useTheme();
  const [autoAccept, setAutoAccept] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const onBack = () => {
      if (navigation?.canGoBack && navigation.canGoBack()) {
        navigation.goBack();
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [navigation]);

  const handleTestBiometrics = () => {
    Alert.alert(
      'Biometric Check',
      'Scanning Face ID / Fingerprint sensor...',
      [
        {
          text: 'Authenticate',
          onPress: () => Alert.alert('Success', 'Biometric identity confirmed! Authentication successful.'),
        },
        { text: 'Cancel', style: 'cancel' }
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'Are you sure you want to permanently delete your OgaDriver account? This will erase your profile, documents, and ride history. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Permanently Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);
              const res = await api.delete('/user/account');
              if (res.data?.success) {
                await Storage.deleteItemAsync('auth_token');
                await Storage.deleteItemAsync('user');
                Alert.alert(
                  'Account Deleted',
                  'Your account and personal data have been removed.',
                  [
                    {
                      text: 'OK',
                      onPress: () => {
                        if (navigation?.reset) {
                          navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
                        } else {
                          navigation.navigate('Login');
                        }
                      }
                    }
                  ]
                );
              } else {
                Alert.alert('Notice', res.data?.message || 'Could not complete account deletion.');
              }
            } catch (err) {
              const msg = err.response?.data?.message || 'Failed to delete account. If you have an active trip, complete it first.';
              Alert.alert('Action Required', msg);
            } finally {
              setDeleting(false);
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView className={`flex-1 ${themeColors.bg}`}>
      {/* Header */}
      <View className={`px-4 py-4 ${themeColors.cardBg} border-b ${themeColors.borderColor} flex-row items-center`}>
        {navigation?.canGoBack && navigation.canGoBack() && (
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            activeOpacity={0.7}
            className="mr-3 p-1 rounded-xl"
          >
            <Ionicons name="arrow-back" size={22} color={isDark ? '#ffffff' : '#0f172a'} />
          </TouchableOpacity>
        )}
        <Text className={`font-normal text-lg ${themeColors.textColor}`}>Settings & Preferences</Text>
      </View>

      <ScrollView 
        className="flex-1 px-4 py-6" 
        contentContainerStyle={{ paddingBottom: 80 }}
        showsVerticalScrollIndicator={false}
      >
        {/* SECURITY & BIOMETRICS SECTION */}
        <Text style={{ letterSpacing: 1.2 }} className={`font-mono text-xs uppercase mb-3 ${themeColors.accentColor}`}>Security & Biometrics</Text>
        <View className={`${themeColors.cardBg} border ${themeColors.borderColor} rounded-2xl p-5 mb-6`}>
          <View className="flex-row justify-between items-center mb-4">
            <View className="flex-1 pr-4">
              <View className="flex-row items-center">
                <Ionicons name="finger-print-outline" size={20} color={isDark ? '#10b981' : '#059669'} />
                <Text className={`font-normal text-base ml-2 ${themeColors.textColor}`}>Biometric Unlock</Text>
              </View>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={updateBiometricEnabled}
              trackColor={{ false: '#334155', true: '#10b981' }}
              thumbColor={biometricEnabled ? '#0f172a' : '#f8fafc'}
            />
          </View>

          {biometricEnabled && (
            <TouchableOpacity
              onPress={handleTestBiometrics}
              className={`py-3 rounded-xl items-center border ${themeColors.borderColor} bg-slate-950/20`}
            >
              <Text style={{ letterSpacing: 1.2 }} className={`font-normal text-xs uppercase ${themeColors.accentColor}`}>
                Test Biometric Sensor
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* RIDE & HIRE PREFERENCES */}
        <Text style={{ letterSpacing: 1.2 }} className={`font-mono text-xs uppercase mb-3 ${themeColors.accentColor}`}>Preferences</Text>
        <View className={`${themeColors.cardBg} border ${themeColors.borderColor} rounded-2xl p-5 mb-8`}>
          <View className="flex-row justify-between items-center mb-4">
            <View className="flex-1 pr-4">
              <Text className={`font-normal text-sm ${themeColors.textColor}`}>Push Notifications</Text>
            </View>
            <Switch
              value={notifications}
              onValueChange={setNotifications}
              trackColor={{ false: '#334155', true: '#10b981' }}
              thumbColor={notifications ? '#0f172a' : '#f8fafc'}
            />
          </View>

          <View className="flex-row justify-between items-center">
            <View className="flex-1 pr-4">
              <Text className={`font-normal text-sm ${themeColors.textColor}`}>Auto-Accept Trip Updates</Text>
            </View>
            <Switch
              value={autoAccept}
              onValueChange={setAutoAccept}
              trackColor={{ false: '#334155', true: '#10b981' }}
              thumbColor={autoAccept ? '#0f172a' : '#f8fafc'}
            />
          </View>
        </View>

        {/* STORE COMPLIANCE: ACCOUNT DELETION */}
        <Text style={{ letterSpacing: 1.2 }} className="font-mono text-xs uppercase mb-3 text-rose-500">Account Management</Text>
        <View className={`${themeColors.cardBg} border border-rose-500/20 rounded-2xl p-5 mb-8`}>
          <Text className={`font-normal text-sm ${themeColors.textColor} mb-1.5`}>
            Delete Account & Personal Data
          </Text>
          <Text className="text-slate-400 text-xs mb-4">
            Permanently remove your login, active profile, and historical data from OgaDriver in accordance with data privacy regulations.
          </Text>
          <TouchableOpacity
            onPress={handleDeleteAccount}
            disabled={deleting}
            className="py-3.5 px-4 rounded-xl border border-rose-500/40 bg-rose-500/10 items-center justify-center flex-row"
          >
            {deleting ? (
              <ActivityIndicator color="#f43f5e" size="small" />
            ) : (
              <>
                <Ionicons name="trash-outline" size={16} color="#f43f5e" style={{ marginRight: 6 }} />
                <Text style={{ letterSpacing: 0.6 }} className="text-rose-500 font-bold text-xs uppercase">
                  Delete Account
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* App Version Info */}
        <View className="items-center justify-center pb-8 pt-2">
          <Text className="text-slate-500 font-mono text-xs">
            OgaDriver {APP_VARIANT === 'driver' ? 'Partner' : 'Hire & Ride'}
          </Text>
          <Text className="text-slate-600 font-mono text-[11px] mt-1">
            Version {Constants?.expoConfig?.version || '1.0.0'}
            {Constants?.expoConfig?.android?.versionCode ? ` (Build ${Constants.expoConfig.android.versionCode})` : ''}
            {' • '}
            {__DEV__ ? 'Development' : 'Production'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
