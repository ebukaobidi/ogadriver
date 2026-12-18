import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, jobService, bookingService, authService, extractArray } from '../../api/api';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useTheme } from '../../context/ThemeContext';
import ContextualPaymentSheet from '../../components/ContextualPaymentSheet';
import { validateCommercialQuote } from '../../utils/commercialHelpers';
import {
  getDriverEligibility,
  savePendingCommercialAction,
  getPendingCommercialAction,
  clearPendingCommercialAction,
} from '../../services/eligibilityService';

export default function DriverJobsScreen({ navigation, route }) {
  const { isDark } = useTheme();
  const [activeMainTab, setActiveMainTab] = useState('market'); // 'market' | 'offers' | 'contracts'
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all' | 'driver_only' | 'with_car' | 'short_term' | 'full_time'
  const [paymentSheetVisible, setPaymentSheetVisible] = useState(false);
  const [paymentQuote, setPaymentQuote] = useState(null);
  const [paymentActivityLabel, setPaymentActivityLabel] = useState('applying for this job');
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [pendingActionContext, setPendingActionContext] = useState(null);

  const createIdempotencyKey = () => {
    const random = global.crypto?.randomUUID ? global.crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    return `MOBILE_${random}`;
  };

  const executeCommercialAction = async (ctx) => {
    if (!ctx) return;
    if (ctx.activity === 'open_job_application' && ctx.jobId) {
      await jobService.apply(ctx.jobId, {
        ...(ctx.payload || {}),
        quote_id: ctx.quoteId,
        idempotency_key: ctx.idempotencyKey,
      });
      Alert.alert('Application Submitted', 'Your professional job application has been submitted.');
      loadData();
    } else if (ctx.activity === 'direct_contract_acceptance' && ctx.contractId) {
      await bookingService.acceptProposal(ctx.contractId, {
        quote_id: ctx.quoteId,
        idempotency_key: ctx.idempotencyKey,
      });
      Alert.alert('Accepted', 'Hire contract accepted and moved to Active Contracts.');
      loadData();
    } else {
      Alert.alert('Unsupported Action', 'This commercial action is not supported.');
    }
  };

  const openContextualPayment = async (activity, label, contextPayload, options = {}) => {
    const ctx = {
      activity,
      ...contextPayload,
      returnScreen: 'DriverJobs',
      originScreen: 'DriverJobs',
      idempotencyKey: contextPayload?.idempotencyKey || createIdempotencyKey(),
    };
    setPaymentActivityLabel(label);
    setPendingActionContext(ctx);
    setPaymentError(null);
    setPaymentQuote(null);
    setPaymentLoading(true);
    setPaymentSheetVisible(true);
    try {
      const oppId = contextPayload?.jobId || contextPayload?.contractId || null;
      const quoteRes = await api.post('/commercial/quotes', {
        activity,
        opportunity_id: oppId,
      });
      const quote = quoteRes?.data || null;
      const validation = validateCommercialQuote(quote);
      if (quote?.quote_id) {
        ctx.quoteId = quote.quote_id;
        setPendingActionContext({ ...ctx });
      }

      if (validation.reason === 'NO_CHARGE_REQUIRED') {
        if (options.requireConfirmation === true) {
          setPaymentQuote(quote);
          setPaymentActivityLabel(label);
          setPendingActionContext({ ...ctx });
        } else {
          setPaymentSheetVisible(false);
          await executeCommercialAction(ctx);
          setPendingActionContext(null);
        }
        return;
      }

      if (!validation.valid) {
        setPaymentError('Authoritative pricing is temporarily unavailable. Please retry.');
        return;
      }

      setPaymentQuote(quote);
    } catch (err) {
      setPaymentError(err?.response?.data?.message || 'Unable to verify eligibility and pricing. Please retry.');
    } finally {
      setPaymentLoading(false);
    }
  };

  const [smartMatchOpen, setSmartMatchOpen] = useState(false);
  const [preferredSchedule, setPreferredSchedule] = useState('Weekdays, 7am – 6pm');
  const [serviceArea, setServiceArea] = useState('Lagos, Lagos State');
  const [driverCity, setDriverCity] = useState('Lagos');
  const [driverState, setDriverState] = useState('Lagos State');
  const [hireRequirements, setHireRequirements] = useState('Any driver hire type');

  const SCHEDULE_PRESETS = [
    'Weekdays, 7am – 6pm',
    'Full-Time Monthly',
    'Daily / Short-Term',
    'Weekly Hire',
    'Weekends Only',
    'Night Shift',
  ];

  const [marketJobs, setMarketJobs] = useState([]);
  const [directOffers, setDirectOffers] = useState([]);
  const [activeContracts, setActiveContracts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState(null);
  const [locating, setLocating] = useState(false);

  const detectLocation = useCallback(async (silent = false) => {
    try {
      setLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (!silent) {
          Alert.alert('Location Required', 'Enable location access to detect your city and state.');
        }
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (loc?.coords) {
        const addressRes = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        if (addressRes && addressRes.length > 0) {
          const place = addressRes[0];
          const city = place.city || place.subregion || place.district || 'Lagos';
          const state = place.region || 'Lagos State';
          setDriverCity(city);
          setDriverState(state);
          setServiceArea(`${city}, ${state}`);
        }
      }
    } catch (e) {
      // Fallback to profile city/state
    } finally {
      setLocating(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const userRes = await authService.getUser().catch(() => null);
      if (userRes) {
        const uCity = userRes.city || userRes.driver?.city || driverCity || 'Lagos';
        const uState = userRes.state || userRes.driver?.state || driverState || 'Lagos State';
        setDriverCity(uCity);
        setDriverState(uState);
        setServiceArea(`${uCity}, ${uState}`);
        const accountId = userRes.id || userRes.user?.id || null;
        if (accountId) {
          const pending = await getPendingCommercialAction(accountId);
          if (pending) {
            const activityLabel = pending.activity === 'direct_contract_acceptance'
              ? 'accepting this direct contract'
              : 'applying for this job';
            await openContextualPayment(
              pending.activity,
              activityLabel,
              {
                jobId: pending.jobId,
                contractId: pending.contractId,
                payload: pending.payload,
                returnScreen: pending.returnScreen,
              },
              { requireConfirmation: true }
            );
          }
        }
      }

      if (activeMainTab === 'market') {
        // Strictly load Driver Hire Jobs of all types (Rides are strictly on the Home screen)
        const jobsRes = await jobService.getJobs({ city: driverCity, state: driverState }).catch(() => ({ data: [] }));
        const nearbyJobsList = extractArray(jobsRes);

        const cityLower = (driverCity || '').toLowerCase();
        const stateLower = (driverState || '').toLowerCase().replace(' state', '');

        const formattedHires = nearbyJobsList.map(j => {
          const locText = `${j.location || ''} ${j.city || ''} ${j.state || ''}`.toLowerCase();
          const isLocal = !cityLower || locText.includes(cityLower) || locText.includes(stateLower);
          const scheduleStr = (j.schedule || j.work_hours || j.contract_type || j.rate_type || 'Flexible Hire').toLowerCase();
          const isWithCar = Boolean(j.vehicle_required || j.with_vehicle);
          const isShortTerm = scheduleStr.includes('day') || scheduleStr.includes('daily') || scheduleStr.includes('hour') || scheduleStr.includes('week');

          let typeLabel = isWithCar ? 'Hire · With Car' : 'Hire · Driver Only';
          if (j.contract_type) {
            typeLabel = `Hire · ${String(j.contract_type).replace(/_/g, ' ').toUpperCase()}`;
          }

          return {
            id: `job_${j.id}`,
            rawId: j.id,
            itemType: isWithCar ? 'with_car' : 'driver_only',
            isWithCar,
            isShortTerm,
            categoryLabel: typeLabel,
            title: j.title || `${j.location || j.city || driverCity} Driver Hire`,
            subtitle: `${j.location || j.city || driverCity} · ${j.schedule || j.work_hours || j.rate_type || 'Full-Time / Contract'}`,
            price: Number(j.daily_rate || j.monthly_rate || j.offered_salary || j.salary || j.agreed_rate || 0),
            isLocal,
            rawItem: j,
          };
        });

        formattedHires.sort((a, b) => Number(b.isLocal) - Number(a.isLocal));
        setMarketJobs(formattedHires);
      } else if (activeMainTab === 'offers') {
        const response = await bookingService.getMyBookings().catch(() => ({ data: [] }));
        const bookingsList = extractArray(response);
        // Strictly hire offers (exclude street rides)
        setDirectOffers(
          bookingsList.filter(b => b.status === 'pending' && b.booking_mode !== 'ride' && b.type !== 'ride')
        );
      } else if (activeMainTab === 'contracts') {
        const response = await bookingService.getMyBookings().catch(() => ({ data: [] }));
        const bookingsList = extractArray(response);
        setActiveContracts(
          bookingsList.filter(
            b => (b.status === 'accepted' || b.status === 'in_progress') && b.booking_mode !== 'ride' && b.type !== 'ride'
          )
        );
      }
    } catch (error) {
      console.error('Error loading driver hire jobs:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeMainTab, driverCity, driverState]);

  useEffect(() => {
    loadData();
    detectLocation(true);
  }, []);

  useEffect(() => {
    loadData();
  }, [activeMainTab]);

  useEffect(() => {
    const pending = route?.params?.pendingCommercialAction;
    if (!pending || route?.params?.refreshAuthoritativeQuote !== true) return;
    const restore = async () => {
      const currentUser = await authService.getCurrentUser().catch(() => null);
      const accountId = currentUser?.id || currentUser?.user?.id || null;
      if (!accountId || String(pending.accountId) !== String(accountId)) return;
      const activityLabel = pending.activity === 'direct_contract_acceptance'
        ? 'accepting this direct contract'
        : 'applying for this job';
      await openContextualPayment(
        pending.activity,
        activityLabel,
        {
          jobId: pending.jobId,
          contractId: pending.contractId,
          payload: pending.payload,
          returnScreen: pending.returnScreen,
        },
        { requireConfirmation: true }
      );
    };
    restore();
  }, [route?.params?.pendingCommercialAction, route?.params?.refreshAuthoritativeQuote]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleAcceptOffer = async (id) => {
    setProcessingId(id);
    try {
      await openContextualPayment('direct_contract_acceptance', 'accepting this direct contract', {
        contractId: id,
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeclineOffer = async (id) => {
    try {
      setProcessingId(id);
      await bookingService.rejectProposal(id);
      Alert.alert('Declined', 'Hire offer declined.');
      loadData();
    } catch (e) {
      Alert.alert('Error', 'Could not decline hire offer.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRecommendHires = async () => {
    setSmartMatchOpen(false);
    try {
      await authService.updateUser({
        preferred_schedule: preferredSchedule,
        service_area: serviceArea,
        hire_notes: hireRequirements,
      });
    } catch (e) {}
    Alert.alert('Preferences Saved', `Matching driver hire contracts around ${serviceArea}.`);
    loadData();
  };

  const filteredMarketJobs = marketJobs.filter(item => {
    if (categoryFilter === 'all') return true;
    if (categoryFilter === 'driver_only') return !item.isWithCar;
    if (categoryFilter === 'with_car') return item.isWithCar;
    if (categoryFilter === 'short_term') return item.isShortTerm;
    if (categoryFilter === 'full_time') return !item.isShortTerm;
    return true;
  });

  const themeStyles = {
    screenBg: isDark ? '#090d16' : '#ffffff',
    cardBg: isDark ? '#121927' : '#f8fafc',
    cardBorder: isDark ? '#1e293b' : '#e2e8f0',
    titleText: isDark ? '#ffffff' : '#047857',
    primaryText: isDark ? '#ffffff' : '#0f172a',
    subText: isDark ? '#94a3b8' : '#64748b',
    brandGreen: isDark ? '#00e588' : '#059669',
    tabBarBg: isDark ? '#0f172a' : '#f1f5f9',
    tabBarBorder: isDark ? '#1e293b' : '#e2e8f0',
    tabInactiveBg: isDark ? 'rgba(30, 41, 59, 0.6)' : '#e2e8f0',
    tabInactiveText: isDark ? '#94a3b8' : '#64748b',
    activeTabBg: isDark ? '#00e588' : '#059669',
    activeTabText: isDark ? '#090d16' : '#ffffff',
    inputBg: isDark ? '#090d16' : '#ffffff',
    inputBorder: isDark ? '#1e293b' : '#cbd5e1',
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeStyles.screenBg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Bar */}
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={{ color: themeStyles.titleText, fontSize: 22, fontWeight: '700' }}>
              Driver Hire Jobs
            </Text>
            <Text style={{ color: themeStyles.subText, fontSize: 12 }}>
              All Hire Types • {driverCity}, {driverState}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity
              onPress={() => detectLocation(false)}
              style={{
                backgroundColor: themeStyles.tabInactiveBg,
                borderColor: themeStyles.tabBarBorder,
                borderWidth: 1,
                width: 38,
                height: 38,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 8,
              }}
            >
              {locating ? (
                <ActivityIndicator size="small" color={themeStyles.brandGreen} />
              ) : (
                <Ionicons name="location-outline" size={18} color={themeStyles.brandGreen} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onRefresh}
              style={{
                backgroundColor: themeStyles.tabInactiveBg,
                borderColor: themeStyles.tabBarBorder,
                borderWidth: 1,
                width: 38,
                height: 38,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="refresh" size={18} color={themeStyles.brandGreen} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Main Tabs */}
        <View
          style={{
            backgroundColor: themeStyles.tabBarBg,
            borderBottomColor: themeStyles.tabBarBorder,
            borderBottomWidth: 1,
            paddingHorizontal: 12,
            paddingVertical: 8,
            flexDirection: 'row',
          }}
        >
          {[
            { key: 'market', label: 'Available Hires' },
            { key: 'offers', label: `Direct Offers${directOffers.length > 0 ? ` (${directOffers.length})` : ''}` },
            { key: 'contracts', label: `Active Hires${activeContracts.length > 0 ? ` (${activeContracts.length})` : ''}` },
          ].map((tab, idx) => (
            <TouchableOpacity
              key={tab.key}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 12,
                alignItems: 'center',
                marginHorizontal: idx === 1 ? 6 : 0,
                backgroundColor: activeMainTab === tab.key ? themeStyles.activeTabBg : themeStyles.tabInactiveBg,
              }}
              onPress={() => setActiveMainTab(tab.key)}
            >
              <Text
                style={{
                  color: activeMainTab === tab.key ? themeStyles.activeTabText : themeStyles.tabInactiveText,
                  fontWeight: '600',
                  fontSize: 12,
                }}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView
          style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12 }}
          contentContainerStyle={{ paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={themeStyles.brandGreen} />
          }
        >
          {/* Auto City & State Dispatch Notice Banner */}
          <View
            style={{
              backgroundColor: isDark ? 'rgba(0, 229, 136, 0.1)' : '#ecfdf5',
              borderColor: isDark ? 'rgba(0, 229, 136, 0.3)' : '#a7f3d0',
              borderWidth: 1,
              borderRadius: 16,
              padding: 14,
              marginBottom: 12,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <View
              style={{
                backgroundColor: themeStyles.brandGreen,
                width: 34,
                height: 34,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 12,
              }}
            >
              <Ionicons name="briefcase" size={18} color={isDark ? '#090d16' : '#ffffff'} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: themeStyles.primaryText, fontSize: 12, fontWeight: '700' }}>
                Auto-Matched Driver Hires: {driverCity}, {driverState}
              </Text>
              <Text style={{ color: themeStyles.subText, fontSize: 11, marginTop: 2 }}>
                Strictly for driver hire jobs of any type (full-time, daily, weekly, monthly, driver-only or with car).
              </Text>
            </View>
          </View>

          {activeMainTab === 'market' && (
            <View>
              {/* Compact Hire Preferences Drawer */}
              <View
                style={{
                  backgroundColor: themeStyles.cardBg,
                  borderColor: themeStyles.cardBorder,
                  borderWidth: 1,
                  borderRadius: 16,
                  padding: 14,
                  marginBottom: 12,
                }}
              >
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                  onPress={() => setSmartMatchOpen(!smartMatchOpen)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                    <Ionicons name="options-outline" size={18} color={themeStyles.brandGreen} style={{ marginRight: 10 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: themeStyles.primaryText, fontSize: 14, fontWeight: '600' }}>
                        Hire Preferences
                      </Text>
                      <Text style={{ color: themeStyles.subText, fontSize: 12 }} numberOfLines={1}>
                        {preferredSchedule} · {serviceArea}
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={smartMatchOpen ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={themeStyles.subText}
                  />
                </TouchableOpacity>

                {smartMatchOpen && (
                  <View
                    style={{ borderTopColor: themeStyles.cardBorder, borderTopWidth: 1, marginTop: 12, paddingTop: 12 }}
                  >
                    <Text style={{ color: themeStyles.subText, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>
                      Preferred Hire Schedule
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                      {SCHEDULE_PRESETS.map(preset => (
                        <TouchableOpacity
                          key={preset}
                          onPress={() => setPreferredSchedule(preset)}
                          style={{
                            backgroundColor:
                              preferredSchedule === preset
                                ? isDark
                                  ? 'rgba(0, 229, 136, 0.18)'
                                  : 'rgba(5, 150, 105, 0.12)'
                                : themeStyles.inputBg,
                            borderColor: preferredSchedule === preset ? themeStyles.brandGreen : themeStyles.inputBorder,
                            borderWidth: 1,
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            borderRadius: 999,
                            marginRight: 8,
                          }}
                        >
                          <Text
                            style={{
                              color: preferredSchedule === preset ? themeStyles.brandGreen : themeStyles.subText,
                              fontSize: 11,
                              fontWeight: '600',
                            }}
                          >
                            {preset}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={{ color: themeStyles.subText, fontSize: 12, fontWeight: '600' }}>
                        City & State
                      </Text>
                      <TouchableOpacity onPress={() => detectLocation(false)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Ionicons name="locate" size={12} color={themeStyles.brandGreen} style={{ marginRight: 3 }} />
                        <Text style={{ color: themeStyles.brandGreen, fontSize: 11, fontWeight: '600' }}>
                          Detect GPS
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      value={serviceArea}
                      onChangeText={setServiceArea}
                      style={{
                        backgroundColor: themeStyles.inputBg,
                        color: themeStyles.primaryText,
                        borderColor: themeStyles.inputBorder,
                        borderWidth: 1,
                        borderRadius: 12,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        fontSize: 12,
                        marginBottom: 12,
                      }}
                      placeholder="e.g. Ikeja, Lagos State"
                      placeholderTextColor={themeStyles.subText}
                    />

                    <Text style={{ color: themeStyles.subText, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>
                      Preferred Hire Terms
                    </Text>
                    <TextInput
                      value={hireRequirements}
                      onChangeText={setHireRequirements}
                      style={{
                        backgroundColor: themeStyles.inputBg,
                        color: themeStyles.primaryText,
                        borderColor: themeStyles.inputBorder,
                        borderWidth: 1,
                        borderRadius: 12,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        fontSize: 12,
                        marginBottom: 12,
                      }}
                      placeholder="Preferred terms..."
                      placeholderTextColor={themeStyles.subText}
                    />

                    <TouchableOpacity
                      style={{
                        backgroundColor: themeStyles.brandGreen,
                        paddingVertical: 12,
                        borderRadius: 12,
                        flexDirection: 'row',
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                      onPress={handleRecommendHires}
                    >
                      <Text style={{ color: themeStyles.activeTabText, fontWeight: '700', fontSize: 12, textTransform: 'uppercase' }}>
                        Save Hire Preferences
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Hire Type Filter Pills (Strictly Hire Types Only) */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {[
                  { id: 'all', label: 'All Hire Types' },
                  { id: 'driver_only', label: 'Driver Only' },
                  { id: 'with_car', label: 'Hire With Car' },
                  { id: 'short_term', label: 'Daily / Weekly' },
                  { id: 'full_time', label: 'Monthly / Full-Time' },
                ].map(cat => (
                  <TouchableOpacity
                    key={cat.id}
                    style={{
                      backgroundColor: categoryFilter === cat.id ? themeStyles.brandGreen : themeStyles.cardBg,
                      borderColor: categoryFilter === cat.id ? themeStyles.brandGreen : themeStyles.cardBorder,
                      borderWidth: 1,
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 999,
                      marginRight: 8,
                    }}
                    onPress={() => setCategoryFilter(cat.id)}
                  >
                    <Text
                      style={{
                        color: categoryFilter === cat.id ? themeStyles.activeTabText : themeStyles.primaryText,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Hire Jobs Stream */}
              {loading ? (
                <View style={{ paddingVertical: 48, alignItems: 'center' }}>
                  <ActivityIndicator color={themeStyles.brandGreen} size="large" />
                  <Text style={{ color: themeStyles.subText, fontSize: 12, marginTop: 8 }}>
                    Loading driver hire jobs in {driverCity}...
                  </Text>
                </View>
              ) : filteredMarketJobs.length > 0 ? (
                filteredMarketJobs.map(item => (
                  <TouchableOpacity
                    key={item.id}
                    style={{
                      backgroundColor: themeStyles.cardBg,
                      borderColor: themeStyles.cardBorder,
                      borderWidth: 1,
                      borderRadius: 16,
                      padding: 16,
                      marginBottom: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                    onPress={() =>
                      navigation.navigate('JobDetails', { jobId: item.rawId })
                    }
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                      <View
                        style={{
                          backgroundColor: isDark ? 'rgba(0, 229, 136, 0.15)' : 'rgba(5, 150, 105, 0.12)',
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 12,
                        }}
                      >
                        <Ionicons name="briefcase-outline" size={20} color={themeStyles.brandGreen} />
                      </View>

                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={{ color: themeStyles.brandGreen, fontSize: 11, fontWeight: '600' }}>
                            {item.categoryLabel}
                          </Text>
                          {item.isLocal && (
                            <Text style={{ color: themeStyles.subText, fontSize: 10, marginLeft: 6 }}>
                              • Near You
                            </Text>
                          )}
                        </View>
                        <Text
                          style={{ color: themeStyles.primaryText, fontWeight: '600', fontSize: 14, marginTop: 2 }}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text
                          style={{ color: themeStyles.subText, fontSize: 12, marginTop: 2 }}
                          numberOfLines={1}
                        >
                          {item.subtitle}
                        </Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ color: themeStyles.brandGreen, fontWeight: '700', fontSize: 14, marginRight: 4 }}>
                        ₦{item.price.toLocaleString()}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={themeStyles.subText} />
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <View
                  style={{
                    backgroundColor: themeStyles.cardBg,
                    borderColor: themeStyles.cardBorder,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 32,
                    alignItems: 'center',
                  }}
                >
                  <Ionicons name="briefcase-outline" size={40} color={themeStyles.subText} />
                  <Text style={{ color: themeStyles.primaryText, fontWeight: '600', fontSize: 14, marginTop: 12 }}>
                    No Driver Hire Jobs Available Right Now
                  </Text>
                  <Text style={{ color: themeStyles.subText, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
                    New driver hire jobs of any type around {driverCity} will appear here automatically.
                  </Text>
                </View>
              )}
            </View>
          )}

          {activeMainTab === 'offers' && (
            <View>
              {loading ? (
                <View style={{ paddingVertical: 48, alignItems: 'center' }}>
                  <ActivityIndicator color={themeStyles.brandGreen} size="large" />
                </View>
              ) : directOffers.length > 0 ? (
                directOffers.map(offer => (
                  <View
                    key={offer.id}
                    style={{
                      backgroundColor: themeStyles.cardBg,
                      borderColor: themeStyles.cardBorder,
                      borderWidth: 1,
                      borderRadius: 16,
                      padding: 16,
                      marginBottom: 12,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Text style={{ color: themeStyles.primaryText, fontWeight: '600', fontSize: 14, flex: 1, marginRight: 8 }}>
                        {offer.title || 'Driver Hire Offer'}
                      </Text>
                      <Text style={{ color: themeStyles.brandGreen, fontWeight: '700', fontSize: 16 }}>
                        ₦{Number(offer.agreed_rate || offer.amount || 0).toLocaleString()}
                      </Text>
                    </View>
                    <Text style={{ color: themeStyles.subText, fontSize: 12, marginBottom: 12 }}>
                      {offer.pickup_location || driverCity} · {offer.rate_type || 'Driver Hire Contract'}
                    </Text>

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        style={{
                          flex: 1,
                          paddingVertical: 10,
                          borderRadius: 12,
                          alignItems: 'center',
                          backgroundColor: themeStyles.brandGreen,
                        }}
                        onPress={() => handleAcceptOffer(offer.id)}
                        disabled={processingId !== null}
                      >
                        <Text style={{ color: themeStyles.activeTabText, fontWeight: '700', fontSize: 12 }}>
                          Accept Hire
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={{
                          flex: 1,
                          paddingVertical: 10,
                          borderRadius: 12,
                          alignItems: 'center',
                          backgroundColor: themeStyles.tabInactiveBg,
                          borderColor: themeStyles.cardBorder,
                          borderWidth: 1,
                        }}
                        onPress={() => handleDeclineOffer(offer.id)}
                        disabled={processingId !== null}
                      >
                        <Text style={{ color: themeStyles.subText, fontWeight: '600', fontSize: 12 }}>
                          Decline
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              ) : (
                <View
                  style={{
                    backgroundColor: themeStyles.cardBg,
                    borderColor: themeStyles.cardBorder,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 32,
                    alignItems: 'center',
                  }}
                >
                  <Ionicons name="mail-open-outline" size={40} color={themeStyles.subText} />
                  <Text style={{ color: themeStyles.primaryText, fontWeight: '600', fontSize: 14, marginTop: 12 }}>
                    No Direct Hire Offers
                  </Text>
                  <Text style={{ color: themeStyles.subText, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
                    Direct driver hire offers from clients in {driverCity} will show here.
                  </Text>
                </View>
              )}
            </View>
          )}

          {activeMainTab === 'contracts' && (
            <View>
              {loading ? (
                <View style={{ paddingVertical: 48, alignItems: 'center' }}>
                  <ActivityIndicator color={themeStyles.brandGreen} size="large" />
                </View>
              ) : activeContracts.length > 0 ? (
                activeContracts.map(contract => (
                  <View
                    key={contract.id}
                    style={{
                      backgroundColor: themeStyles.cardBg,
                      borderColor: themeStyles.cardBorder,
                      borderWidth: 1,
                      borderRadius: 16,
                      padding: 16,
                      marginBottom: 12,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={{ color: themeStyles.primaryText, fontWeight: '600', fontSize: 14 }}>
                        {contract.title || 'Active Driver Hire'}
                      </Text>
                      <Text style={{ color: themeStyles.brandGreen, fontSize: 12, fontWeight: '700' }}>
                        ACTIVE
                      </Text>
                    </View>

                    <Text style={{ color: themeStyles.subText, fontSize: 12, marginBottom: 12 }}>
                      {contract.pickup_location || driverCity} · {contract.start_date || 'Ongoing Contract'}
                    </Text>

                    <View
                      style={{
                        borderTopColor: themeStyles.cardBorder,
                        borderTopWidth: 1,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: 10,
                      }}
                    >
                      <Text style={{ color: themeStyles.primaryText, fontWeight: '700', fontSize: 16 }}>
                        ₦{Number(contract.agreed_rate || contract.amount || 0).toLocaleString()}
                      </Text>
                      <TouchableOpacity
                        style={{
                          backgroundColor: themeStyles.tabInactiveBg,
                          borderColor: themeStyles.cardBorder,
                          borderWidth: 1,
                          paddingHorizontal: 14,
                          paddingVertical: 6,
                          borderRadius: 12,
                        }}
                        onPress={() =>
                          navigation.navigate('JobDetails', { jobId: contract.id })
                        }
                      >
                        <Text style={{ color: themeStyles.primaryText, fontSize: 12, fontWeight: '600' }}>
                          Details
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              ) : (
                <View
                  style={{
                    backgroundColor: themeStyles.cardBg,
                    borderColor: themeStyles.cardBorder,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 32,
                    alignItems: 'center',
                  }}
                >
                  <Ionicons name="document-text-outline" size={40} color={themeStyles.subText} />
                  <Text style={{ color: themeStyles.primaryText, fontWeight: '600', fontSize: 14, marginTop: 12 }}>
                    No Active Hire Contracts
                  </Text>
                  <Text style={{ color: themeStyles.subText, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
                    Accepted driver hire contracts appear here.
                  </Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <ContextualPaymentSheet
        visible={paymentSheetVisible}
        activityLabel={paymentActivityLabel}
        quote={paymentQuote}
        loading={paymentLoading}
        submitting={paymentSubmitting}
        error={paymentError}
        onRefreshQuote={() =>
          pendingActionContext &&
          openContextualPayment(
            pendingActionContext.activity,
            paymentActivityLabel,
            pendingActionContext
          )
        }
        onFundWallet={async () => {
          const currentUser = await authService.getCurrentUser().catch(() => null);
          const accountId = currentUser?.id || currentUser?.user?.id || null;
          const saved = await savePendingCommercialAction(pendingActionContext, accountId);
          setPaymentSheetVisible(false);
          navigation.navigate('Earnings', {
            pendingCommercialAction: saved ? pendingActionContext : null,
          });
        }}
        onConfirmAction={async () => {
          if (paymentSubmitting || !pendingActionContext) return;
          setPaymentSubmitting(true);
          try {
            await executeCommercialAction(pendingActionContext);
            await clearPendingCommercialAction();
            setPaymentSheetVisible(false);
            setPendingActionContext(null);
          } catch (err) {
            const msg = err?.response?.data?.message || 'Unable to complete action. Please try again.';
            Alert.alert('Action Failed', msg);
          } finally {
            setPaymentSubmitting(false);
          }
        }}
        onDismiss={() => setPaymentSheetVisible(false)}
      />
    </SafeAreaView>
  );
}
