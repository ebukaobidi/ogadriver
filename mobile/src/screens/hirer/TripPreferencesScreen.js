import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  Platform,
  BackHandler,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFERENCES_STORAGE_KEY = '@oga_trip_chauffeur_preferences';

export const DEFAULT_PREFERENCES = {
  // Trip & Cabin Comfort
  acPreferred: true,
  quietRide: false,
  petFriendly: false,
  luggageAssistance: true,
  musicSelection: false,
  highwayPreferred: true,

  // Driver & Executive Standards
  femaleDriverOnly: false,
  corporateAccount: false,
  executiveSuited: false,
  nonSmoking: true,
  securityTrained: false,
};

export default function TripPreferencesScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();

  // Load initial preferences from route params or defaults
  const [preferences, setPreferences] = useState(() => {
    return {
      ...DEFAULT_PREFERENCES,
      ...(route.params?.preferences || {}),
    };
  });

  // Handle hardware back on Android
  React.useEffect(() => {
    const onBack = () => {
      handleSaveAndReturn();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [preferences]);

  const togglePref = (key) => {
    setPreferences((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSaveAndReturn = async () => {
    try {
      await AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch (e) {
      // quiet catch
    }

    if (route.params?.onSave) {
      route.params.onSave(preferences);
    }
    navigation.goBack();
  };

  const theme = {
    bg: isDark ? '#090d16' : '#f8fafc',
    card: isDark ? '#121927' : '#ffffff',
    border: isDark ? '#1e293b' : '#e2e8f0',
    textPrimary: isDark ? '#ffffff' : '#0f172a',
    textSecondary: isDark ? '#94a3b8' : '#64748b',
    brandGreen: '#10b981',
    switchTrackFalse: isDark ? '#334155' : '#cbd5e1',
  };

  const activeCount = Object.values(preferences).filter(Boolean).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: theme.border,
          backgroundColor: theme.card,
        }}
      >
        <TouchableOpacity
          onPress={handleSaveAndReturn}
          activeOpacity={0.7}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>

        <View style={{ alignItems: 'center' }}>
          <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '800' }}>
            Trip & Driver Preferences
          </Text>
          <Text style={{ color: theme.brandGreen, fontSize: 11, fontWeight: '600' }}>
            {activeCount} Customizations Active
          </Text>
        </View>

        <TouchableOpacity
          onPress={handleSaveAndReturn}
          activeOpacity={0.7}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 16,
            backgroundColor: theme.brandGreen,
          }}
        >
          <Text style={{ color: '#090d16', fontSize: 12, fontWeight: '800' }}>Done</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom + 80, 100),
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Banner Info */}
        <View
          style={{
            backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.06)',
            borderColor: 'rgba(16, 185, 129, 0.25)',
            borderWidth: 1,
            borderRadius: 16,
            padding: 14,
            marginBottom: 20,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Ionicons name="shield-checkmark" size={24} color={theme.brandGreen} style={{ marginRight: 12 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
              Tailored Executive Hospitality
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11, marginTop: 2, lineHeight: 16 }}>
              Your selected trip & driver preferences are automatically matched with verified drivers upon booking.
            </Text>
          </View>
        </View>

        {/* SECTION 1: TRIP & CABIN COMFORT */}
        <Text
          style={{
            color: theme.textSecondary,
            fontSize: 11,
            fontWeight: '800',
            letterSpacing: 1,
            textTransform: 'uppercase',
            marginBottom: 10,
            paddingHorizontal: 4,
          }}
        >
          Trip & Cabin Environment
        </Text>

        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: theme.border,
            paddingHorizontal: 16,
            paddingVertical: 8,
            marginBottom: 24,
          }}
        >
          {/* Air Conditioning Preferred */}
          <PreferenceRow
            icon="snow"
            title="Air Conditioning Preferred"
            subtitle="Driver keeps AC turned on during trips"
            value={preferences.acPreferred}
            onToggle={() => togglePref('acPreferred')}
            theme={theme}
            isLast={false}
          />

          {/* Quiet Ride */}
          <PreferenceRow
            icon="volume-mute"
            title="Quiet Ride (No chatting)"
            subtitle="Driver maintains silent executive cabin"
            value={preferences.quietRide}
            onToggle={() => togglePref('quietRide')}
            theme={theme}
            isLast={false}
          />

          {/* Pet Friendly */}
          <PreferenceRow
            icon="paw"
            title="Pet Friendly"
            subtitle="Permits small pets in vehicle"
            value={preferences.petFriendly}
            onToggle={() => togglePref('petFriendly')}
            theme={theme}
            isLast={false}
          />

          {/* Luggage Assistance */}
          <PreferenceRow
            icon="briefcase"
            title="Luggage Assistance"
            subtitle="Driver assists with loading and unloading luggage"
            value={preferences.luggageAssistance}
            onToggle={() => togglePref('luggageAssistance')}
            theme={theme}
            isLast={false}
          />

          {/* Music / Radio Selection */}
          <PreferenceRow
            icon="musical-notes"
            title="Music / Radio Selection"
            subtitle="Hirer controls cabin audio or chooses silent radio"
            value={preferences.musicSelection}
            onToggle={() => togglePref('musicSelection')}
            theme={theme}
            isLast={false}
          />

          {/* Highway / Toll Route Preferred */}
          <PreferenceRow
            icon="speedometer"
            title="Highway / Toll Route Preferred"
            subtitle="Faster expressway transit, tolls included in fare"
            value={preferences.highwayPreferred}
            onToggle={() => togglePref('highwayPreferred')}
            theme={theme}
            isLast={true}
          />
        </View>

        {/* SECTION 2: CHAUFFEUR STANDARDS */}
        <Text
          style={{
            color: theme.textSecondary,
            fontSize: 11,
            fontWeight: '800',
            letterSpacing: 1,
            textTransform: 'uppercase',
            marginBottom: 10,
            paddingHorizontal: 4,
          }}
        >
          Driver & Account Standards
        </Text>

        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: theme.border,
            paddingHorizontal: 16,
            paddingVertical: 8,
            marginBottom: 24,
          }}
        >
          {/* Female Driver Only */}
          <PreferenceRow
            icon="woman"
            title="Female Driver Only"
            subtitle="Prioritize verified female drivers"
            value={preferences.femaleDriverOnly}
            onToggle={() => togglePref('femaleDriverOnly')}
            theme={theme}
            isLast={false}
          />

          {/* Corporate / Business Account */}
          <PreferenceRow
            icon="business"
            title="Corporate / Business Account"
            subtitle="Bill rides directly to your registered company"
            value={preferences.corporateAccount}
            onToggle={() => togglePref('corporateAccount')}
            theme={theme}
            isLast={false}
          />

          {/* Executive Suited Driver */}
          <PreferenceRow
            icon="shirt"
            title="Executive Suited Driver"
            subtitle="Driver dressed in full corporate formal attire"
            value={preferences.executiveSuited}
            onToggle={() => togglePref('executiveSuited')}
            theme={theme}
            isLast={false}
          />

          {/* Non-Smoking Driver */}
          <PreferenceRow
            icon="leaf"
            title="Non-Smoking Driver"
            subtitle="Guaranteed smoke-free cabin and driver"
            value={preferences.nonSmoking}
            onToggle={() => togglePref('nonSmoking')}
            theme={theme}
            isLast={false}
          />

          {/* Security / Armed Escort Trained */}
          <PreferenceRow
            icon="shield-half"
            title="Security / Escort Trained"
            subtitle="Driver certified in VIP anti-ambush tactics"
            value={preferences.securityTrained}
            onToggle={() => togglePref('securityTrained')}
            theme={theme}
            isLast={true}
          />
        </View>
      </ScrollView>

      {/* Floating Save Button at Bottom */}
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: theme.card,
          borderTopWidth: 1,
          borderTopColor: theme.border,
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom + 8, 16),
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.1,
          shadowRadius: 6,
          elevation: 10,
        }}
      >
        <TouchableOpacity
          onPress={handleSaveAndReturn}
          activeOpacity={0.85}
          style={{
            backgroundColor: theme.brandGreen,
            borderRadius: 16,
            paddingVertical: 14,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
          }}
        >
          <Ionicons name="checkmark-circle" size={18} color="#090d16" style={{ marginRight: 8 }} />
          <Text style={{ color: '#090d16', fontSize: 14, fontWeight: '800', letterSpacing: 0.3 }}>
            Apply Preferences ({activeCount})
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function PreferenceRow({ icon, title, subtitle, value, onToggle, theme, isLast }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: theme.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12 }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: value ? 'rgba(16, 185, 129, 0.15)' : (theme.isDark ? '#1e293b' : '#f1f5f9'),
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 12,
          }}
        >
          <Ionicons
            name={icon}
            size={18}
            color={value ? theme.brandGreen : theme.textSecondary}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
            {title}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 11, marginTop: 2, lineHeight: 15 }}>
            {subtitle}
          </Text>
        </View>
      </View>

      <Switch
        value={value}
        onValueChange={onToggle}
        trackColor={{ false: theme.switchTrackFalse, true: theme.brandGreen }}
        thumbColor={value ? '#ffffff' : '#f4f3f4'}
      />
    </View>
  );
}
