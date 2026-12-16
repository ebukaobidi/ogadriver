import React, { useState, useEffect } from 'react';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as SecureStore from 'expo-secure-store';
import { Platform, View, ActivityIndicator, Text } from 'react-native';

import DriverLoginScreen from '../screens/driver/DriverLoginScreen';
import DriverRegisterScreen from '../screens/driver/DriverRegisterScreen';
import HirerLoginScreen from '../screens/hirer/HirerLoginScreen';
import HirerRegisterScreen from '../screens/hirer/HirerRegisterScreen';
import DriverStatusScreen from '../screens/driver/DriverStatusScreen';
import DriverApplicationReviewScreen from '../screens/driver/DriverApplicationReviewScreen';
import AppSettingsScreen from '../screens/shared/AppSettingsScreen';
import HybridNavigator from './HybridNavigator';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { CountryProvider } from '../context/CountryContext';
import api, { authService } from '../api/api';
import Constants from 'expo-constants';
import { APP_VARIANT } from '../config/appVariant';

const resolveIsHirer = () => {
  const pkg = (Constants?.expoConfig?.android?.package || Constants?.manifest?.android?.package || '').toLowerCase();
  if (pkg.includes('partner') || pkg.includes('driver')) return false;
  if (pkg.includes('hirer') || pkg.includes('ride')) return true;
  return (APP_VARIANT || process.env.EXPO_PUBLIC_APP_VARIANT) === 'hirer';
};
import { registerForPushNotificationsAsync } from '../services/notifications';

const Storage = {
  getItemAsync: async (key) => {
    try {
      if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      return await SecureStore.getItemAsync(key);
    } catch (e) {
      return null;
    }
  },
  setItemAsync: async (key, value) => {
    try {
      if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.setItem(key, value) : null;
      return await SecureStore.setItemAsync(key, value);
    } catch (e) {}
  },
  deleteItemAsync: async (key) => {
    try {
      if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.removeItem(key) : null;
      return await SecureStore.deleteItemAsync(key);
    } catch (e) {}
  }
};

const Stack = createNativeStackNavigator();

const customDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#090d16',
    card: '#090d16',
    text: '#ffffff',
    border: '#1e293b',
  },
};

const customLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#f8fafc',
    card: '#ffffff',
    text: '#0f172a',
    border: '#e2e8f0',
  },
};

export default function AppNavigator() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);

  const checkAuth = async () => {
    const isHirerApp = resolveIsHirer();
    let finished = false;

    const safetyTimeout = setTimeout(() => {
      if (!finished) {
        finished = true;
        setIsLoading(false);
      }
    }, 2200);

    try {
      const token = await Storage.getItemAsync('auth_token');
      if (token) {
        // Validate token against live backend /auth/me with short timeout
        let liveUser = null;
        try {
          const meRes = await api.get('/auth/me', { timeout: 2000 });
          liveUser = meRes?.data?.user || meRes?.data?.data || null;
          if (liveUser) {
            await Storage.setItemAsync('user', JSON.stringify(liveUser));
          }
        } catch (err) {
          if (err?.response?.status === 401 || err?.response?.status === 403) {
            await Storage.deleteItemAsync('auth_token');
            await Storage.deleteItemAsync('user');
            if (!finished) {
              finished = true;
              clearTimeout(safetyTimeout);
              setIsAuthenticated(false);
              setIsLoading(false);
            }
            return;
          }
          // Network offline fallback to cached user
          liveUser = await authService.getUser().catch(() => null);
        }

        const role = String(liveUser?.role?.slug || liveUser?.role?.name || liveUser?.role || '').toLowerCase();
        const hasValidUser = liveUser && (liveUser.id || liveUser.email || liveUser.phone);
        const roleMatchesVariant = isHirerApp
          ? (role === 'hirer' || role === 'employer')
          : (role === 'driver');

        if (hasValidUser && roleMatchesVariant) {
          setIsAuthenticated(true);
          setUserRole(role);
          registerForPushNotificationsAsync();
        } else {
          await Storage.deleteItemAsync('auth_token');
          await Storage.deleteItemAsync('user');
          setIsAuthenticated(false);
        }
      } else {
        setIsAuthenticated(false);
      }
    } catch (e) {
      setIsAuthenticated(false);
    } finally {
      if (!finished) {
        finished = true;
        clearTimeout(safetyTimeout);
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const handleLogin = (user) => {
    setIsAuthenticated(true);
    setUserRole(user?.role);
  };

  const handleLogout = async () => {
    await Storage.deleteItemAsync('auth_token');
    await Storage.deleteItemAsync('user');
    const activeAccountId = await Storage.getItemAsync('ogadriver_pending_commercial_active_account');
    if (activeAccountId) {
      await Storage.deleteItemAsync(`ogadriver_pending_commercial_action_${activeAccountId}`);
      await Storage.deleteItemAsync('ogadriver_pending_commercial_active_account');
    }
    setIsAuthenticated(false);
    setUserRole(null);
  };

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: '#090d16', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#00e588" />
        <Text style={{ color: '#94a3b8', fontSize: 12, marginTop: 10, fontWeight: '600' }}>
          Loading OgaDriver...
        </Text>
      </View>
    );
  }

  const linking = {
    prefixes: [
      'ogadriver-partner://',
      'ogadriver-hirer://',
      'ogadriver://',
      'https://ogadriver.ng',
      'https://*.ogadriver.ng'
    ],
    config: {
      screens: {
        Login: 'login',
        Register: 'register',
        DriverStatus: 'driver-status',
        DriverApplicationReview: 'driver-review',
        Main: {
          screens: {
            Home: 'home',
            Profile: 'profile',
            Jobs: 'jobs/:id'
          }
        },
        AppSettings: 'settings',
      },
    },
  };

  return (
    <ThemeProvider>
      <ThemedNavigationContent
        linking={linking}
        isAuthenticated={isAuthenticated}
        handleLogin={handleLogin}
        handleLogout={handleLogout}
      />
    </ThemeProvider>
  );
}

function ThemedNavigationContent({ linking, isAuthenticated, handleLogin, handleLogout }) {
  const { isDark } = useTheme();
  const isHirerApp = resolveIsHirer();

  return (
    <NavigationContainer
      linking={linking}
      theme={isDark ? customDarkTheme : customLightTheme}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          <>
            <Stack.Screen
              name="Login"
              component={isHirerApp ? HirerLoginScreen : DriverLoginScreen}
              initialParams={{ onLogin: handleLogin }}
            />
            <Stack.Screen
              name="Register"
              component={isHirerApp ? HirerRegisterScreen : DriverRegisterScreen}
              initialParams={{ onLogin: handleLogin }}
            />
            {!isHirerApp && (
              <>
                <Stack.Screen
                  name="DriverStatus"
                  component={DriverStatusScreen}
                  initialParams={{ onLogin: handleLogin }}
                />
                <Stack.Screen
                  name="DriverApplicationReview"
                  component={DriverApplicationReviewScreen}
                  initialParams={{ onLogin: handleLogin }}
                />
              </>
            )}
          </>
        ) : (
          <>
            <Stack.Screen name="Main" component={HybridNavigator} initialParams={{ onLogout: handleLogout }} />
            <Stack.Screen name="AppSettings" component={AppSettingsScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
