import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

import NaijaDriverHomeScreen from '../screens/driver/NaijaDriverHomeScreen';
import DriverJobsScreen from '../screens/driver/DriverJobsScreen';
import EarningsScreen from '../screens/driver/EarningsScreen';
import DriverProfileScreen from '../screens/driver/DriverProfileScreen';
import DriverWalletScreen from '../screens/driver/DriverWalletScreen';
import InstantCashoutScreen from '../screens/driver/InstantCashoutScreen';
import DriverSubscriptionScreen from '../screens/driver/DriverSubscriptionScreen';
import BoostProfileScreen from '../screens/driver/BoostProfileScreen';
import DriverDocumentsScreen from '../screens/driver/DriverDocumentsScreen';
import DriverAssessmentScreen from '../screens/driver/DriverAssessmentScreen';
import VehicleInspectionScreen from '../screens/driver/VehicleInspectionScreen';
import ProposalsScreen from '../screens/driver/ProposalsScreen';
import ScheduleScreen from '../screens/driver/ScheduleScreen';
import JobDetailsScreen from '../screens/hirer/JobDetailsScreen';
import ReferralScreen from '../screens/shared/ReferralScreen';
import LoyaltyScreen from '../screens/shared/LoyaltyScreen';
import ChatScreen from '../screens/shared/ChatScreen';
import ConversationsListScreen from '../screens/shared/ConversationsListScreen';
import AppSettingsScreen from '../screens/shared/AppSettingsScreen';
import EmergencySosScreen from '../screens/shared/EmergencySosScreen';
import KycVerificationScreen from '../screens/shared/KycVerificationScreen';
import PaymentCardsScreen from '../screens/shared/PaymentCardsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

/**
 * Screens reachable from every tab stack, so any button can open them
 * regardless of which tab the partner is currently on.
 */
function sharedScreens() {
  return (
    <>
      <Stack.Screen name="JobDetails" component={JobDetailsScreen} />
      <Stack.Screen name="DriverWallet" component={DriverWalletScreen} />
      <Stack.Screen name="PaymentCards" component={PaymentCardsScreen} />
      <Stack.Screen name="InstantCashout" component={InstantCashoutScreen} />
      <Stack.Screen name="DriverSubscription" component={DriverSubscriptionScreen} />
      <Stack.Screen name="BoostProfile" component={BoostProfileScreen} />
      <Stack.Screen name="DriverDocuments" component={DriverDocumentsScreen} />
      <Stack.Screen name="DriverAssessment" component={DriverAssessmentScreen} />
      <Stack.Screen name="VehicleInspection" component={VehicleInspectionScreen} />
      <Stack.Screen name="Proposals" component={ProposalsScreen} />
      <Stack.Screen name="Schedule" component={ScheduleScreen} />
      <Stack.Screen name="Referrals" component={ReferralScreen} />
      <Stack.Screen name="Loyalty" component={LoyaltyScreen} />
      <Stack.Screen name="Conversations" component={ConversationsListScreen} />
      <Stack.Screen name="Chat" component={ChatScreen} />
      <Stack.Screen name="AppSettings" component={AppSettingsScreen} />
      <Stack.Screen name="EmergencySos" component={EmergencySosScreen} />
      <Stack.Screen name="KycVerification" component={KycVerificationScreen} />
    </>
  );
}

function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DashboardMain" component={NaijaDriverHomeScreen} />
      {sharedScreens()}
    </Stack.Navigator>
  );
}

function JobsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="JobsMain" component={DriverJobsScreen} />
      {sharedScreens()}
    </Stack.Navigator>
  );
}

function EarningsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="EarningsMain" component={EarningsScreen} />
      {sharedScreens()}
    </Stack.Navigator>
  );
}

function AccountStack({ route }) {
  const params = route?.params || {};
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DriverProfileMain" component={DriverProfileScreen} initialParams={params} />
      {sharedScreens()}
    </Stack.Navigator>
  );
}

export default function DriverNavigator({ route: parentRoute }) {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const params = parentRoute?.params || {};

  const activeColor = isDark ? '#00e588' : '#059669';
  const inactiveColor = isDark ? '#64748b' : '#94a3b8';
  const tabBg = isDark ? '#090d16' : '#ffffff';
  const tabBorder = isDark ? '#1e293b' : '#e2e8f0';

  const bottomInset = insets.bottom > 0 ? insets.bottom : (Platform.OS === 'android' ? 12 : 24);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'Home') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'Jobs') {
            iconName = focused ? 'briefcase' : 'briefcase-outline';
          } else if (route.name === 'Earnings') {
            iconName = focused ? 'wallet' : 'wallet-outline';
          } else if (route.name === 'Profile') {
            iconName = focused ? 'person' : 'person-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor: tabBg,
          borderTopWidth: 1,
          borderTopColor: tabBorder,
          height: Platform.OS === 'ios' ? 56 + bottomInset : (bottomInset > 0 ? 56 + bottomInset : 62),
          paddingBottom: bottomInset > 0 ? bottomInset : (Platform.OS === 'ios' ? 24 : 8),
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeStack} />
      <Tab.Screen name="Jobs" component={JobsStack} />
      <Tab.Screen name="Earnings" component={EarningsStack} />
      <Tab.Screen name="Profile" component={AccountStack} initialParams={params} />
    </Tab.Navigator>
  );
}
