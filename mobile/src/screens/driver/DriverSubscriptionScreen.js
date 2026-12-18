import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Modal, Platform, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { useTheme } from '../../context/ThemeContext';
import HeaderBar from '../../components/HeaderBar';
import { authService, walletService, api } from '../../api/api';
import { savePendingCommercialAction } from '../../services/eligibilityService';

export default function DriverSubscriptionScreen({ navigation }) {
  const { isDark } = useTheme();
  const [selectedPlan, setSelectedPlan] = useState('weekly');
  const [loading, setLoading] = useState(false);
  const [userWallet, setUserWallet] = useState(0);
  const [hasVehicle, setHasVehicle] = useState(false);
  const [planMode, setPlanMode] = useState('without_car'); // 'with_car' | 'without_car'
  const [customPlansWithCar, setCustomPlansWithCar] = useState(null);
  const [customPlansWithoutCar, setCustomPlansWithoutCar] = useState(null);
  const [activeSubscription, setActiveSubscription] = useState(null);
  const subscriptionKeyRef = useRef({ planId: null, key: null });

  // Paystack WebView state for direct checkout
  const [paystackUrl, setPaystackUrl] = useState(null);
  const [paystackRef, setPaystackRef] = useState(null);
  const [showPaystackModal, setShowPaystackModal] = useState(false);

  const themeStyles = {
    screenBg: isDark ? '#090d16' : '#ffffff',
    cardBg: isDark ? '#121927' : '#f8fafc',
    cardBorder: isDark ? '#1e293b' : '#e2e8f0',
    itemBg: isDark ? '#090d16' : '#ffffff',
    itemBorder: isDark ? '#1e293b' : '#cbd5e1',
    titleText: isDark ? '#ffffff' : '#047857',
    primaryText: isDark ? '#ffffff' : '#0f172a',
    subText: isDark ? '#94a3b8' : '#64748b',
    brandGreen: isDark ? '#00e588' : '#059669',
    headerBtnBg: isDark ? '#0f172a' : '#f1f5f9',
    headerBtnBorder: isDark ? '#1e293b' : '#e2e8f0',
  };

  useEffect(() => {
    loadSubscriptionData();
  }, []);

  const loadSubscriptionData = async () => {
    try {
      const [res, plansRes, userRes] = await Promise.all([
        api.get('/subscriptions/status').catch(() => null),
        api.get('/subscriptions/plans').catch(() => null),
        authService.getUser().catch(() => null)
      ]);

      if (userRes) {
        const isCarAttached = Boolean(userRes.driver?.has_vehicle || userRes.driver?.vehicle_make || userRes.driver?.vehicle);
        setHasVehicle(isCarAttached);
        setPlanMode(isCarAttached ? 'with_car' : 'without_car');
      }

      if (plansRes?.data?.success) {
        if (plansRes.data.plans_with_car && plansRes.data.plans_with_car.length > 0) {
          setCustomPlansWithCar(plansRes.data.plans_with_car.map(p => ({
            id: p.slug || p.id,
            server_id: p.id,
            name: p.name,
            durationDays: p.durationDays || 30,
            price: p.amount || 0,
            dailyEquivalent: p.dailyEquivalent || 0,
            savingsLabel: p.savingsLabel || '',
            popular: Boolean(p.popular || p.isPopular),
            bestValue: Boolean(p.bestValue),
            features: (p.features || []).slice(0, 3),
            description: p.limits || `${p.durationDays || 30}-day active dispatch pass`
          })));
        }
        if (plansRes.data.plans_without_car && plansRes.data.plans_without_car.length > 0) {
          setCustomPlansWithoutCar(plansRes.data.plans_without_car.map(p => ({
            id: p.slug || p.id,
            server_id: p.id,
            name: p.name,
            durationDays: p.durationDays || 30,
            price: p.amount || 0,
            dailyEquivalent: p.dailyEquivalent || 0,
            savingsLabel: p.savingsLabel || '',
            popular: Boolean(p.popular || p.isPopular),
            bestValue: Boolean(p.bestValue),
            features: (p.features || []).slice(0, 3),
            description: p.limits || `${p.durationDays || 30}-day active driver hire pass`
          })));
        }
      }

      if (res?.data?.success) {
        if (res.data.wallet_balance !== undefined) {
          setUserWallet(Number(res.data.wallet_balance) || 0);
        }
        if (res.data.status === 'active' && res.data.expires_at) {
          setActiveSubscription({
            status: 'active',
            planName: res.data.active_plan || res.data.subscription?.type || 'Active Partner Pass',
            daysRemaining: res.data.days_remaining || Math.max(1, Math.ceil((new Date(res.data.expires_at) - new Date()) / (1000 * 60 * 60 * 24))),
            expiresAt: new Date(res.data.expires_at).toLocaleDateString('en-GB')
          });
        } else {
          setActiveSubscription(null);
        }
      }
    } catch (e) {
      console.log('Error fetching subscription status:', e);
    }
  };

  const PLANS_WITH_CAR = [
    {
      id: 'daily',
      name: '1-Day Pass',
      durationDays: 1,
      price: 300,
      dailyEquivalent: 300,
      savingsLabel: 'Daily Access',
      description: '24-hour ride & hire dispatch access.',
      features: [
        '24hr live ride & hire requests',
        '0% commission — keep 100% fare',
        'City & state priority matching'
      ]
    },
    {
      id: 'weekly',
      name: '7-Day Partner Pass',
      durationDays: 7,
      price: 1750,
      dailyEquivalent: 250,
      savingsLabel: 'Save 17% • ₦250/day',
      popular: true,
      description: '7 days continuous ride & hire access.',
      features: [
        '7 days unlimited dispatch access',
        '0% commission on all trips',
        'Priority city & airport radar'
      ]
    },
    {
      id: 'monthly',
      name: '30-Day Pro Pass',
      durationDays: 30,
      price: 6000,
      dailyEquivalent: 200,
      savingsLabel: 'Save 33% • ₦200/day',
      description: 'Full month active dispatch without daily renewals.',
      features: [
        '30 days uninterrupted access',
        'Top ranking in client searches',
        '0% commission guaranteed'
      ]
    },
    {
      id: 'quarterly',
      name: '90-Day Master Pass',
      durationDays: 90,
      price: 13500,
      dailyEquivalent: 150,
      savingsLabel: 'Save 50% • ₦150/day',
      bestValue: true,
      description: 'Best value for full-time partner drivers.',
      features: [
        '90 days unlimited ride & hire access',
        'Verified Master Partner badge',
        '0% commission on all earnings'
      ]
    }
  ];

  const PLANS_WITHOUT_CAR = [
    {
      id: 'daily',
      name: '1-Day Hire Pass',
      durationDays: 1,
      price: 300,
      dailyEquivalent: 300,
      savingsLabel: 'Daily Access',
      description: '24-hour access to driver hire requests.',
      features: [
        '24hr access to city & state job offers',
        'Direct client & employer requests',
        '0% commission on your salary'
      ]
    },
    {
      id: 'weekly',
      name: '7-Day Driver Pass',
      durationDays: 7,
      price: 1500,
      dailyEquivalent: 214,
      savingsLabel: 'Save 28% • ₦214/day',
      popular: true,
      description: '7 days priority matching with car owners.',
      features: [
        'Priority matching in your city & state',
        'Instant alerts for new hire requests',
        '0% commission on contracts'
      ]
    },
    {
      id: 'monthly',
      name: '30-Day Career Pass',
      durationDays: 30,
      price: 5000,
      dailyEquivalent: 166,
      savingsLabel: 'Save 44% • ₦166/day',
      description: '30 days top visibility for personal & corporate hires.',
      features: [
        'Top listing in client driver directory',
        'Direct corporate & family hire offers',
        '0% commission on monthly pay'
      ]
    },
    {
      id: 'quarterly',
      name: '90-Day Master Pass',
      durationDays: 90,
      price: 12000,
      dailyEquivalent: 133,
      savingsLabel: 'Save 55% • ₦133/day',
      bestValue: true,
      description: 'Lowest daily rate for professional drivers.',
      features: [
        '90 days priority placement access',
        'Verified Master Driver badge',
        '0% commission on all contracts'
      ]
    }
  ];

  const SUBSCRIPTION_PLANS = planMode === 'with_car'
    ? (customPlansWithCar || PLANS_WITH_CAR)
    : (customPlansWithoutCar || PLANS_WITHOUT_CAR);

  const executeSubscription = async (plan, paymentMethod) => {
    setLoading(true);
    try {
      const planId = String(plan.server_id || plan.id);
      const unresolved = subscriptionKeyRef.current;
      const reuseAttempt = unresolved.planId === planId
        && unresolved.key
        && unresolved.quote?.quote_id
        && !unresolved.completed;
      let quote = reuseAttempt ? unresolved.quote : null;
      if (!quote) {
        const quoteRes = await api.post('/commercial/quotes', {
          activity: 'ride_subscription_purchase',
          plan_id: plan.server_id || plan.id,
        });
        quote = quoteRes?.data;
        subscriptionKeyRef.current = {
          planId,
          quote,
          completed: false,
          key: `MOBILE_SUB_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        };
      }
      if (!quote?.quote_id) throw new Error('Unable to issue an authoritative subscription quote.');
      if (!quote.eligible) throw new Error(quote.message || 'Ride subscription is not currently eligible.');
      if ((quote.effective_charge_kobo || 0) > (quote.wallet_balance_kobo || 0)) {
        subscriptionKeyRef.current.completed = true;
        const err = new Error('Insufficient wallet balance.');
        err.response = { data: { insufficient_balance: true, credit_wallet: true } };
        throw err;
      }
      const key = subscriptionKeyRef.current.key;
      const res = await api.post('/subscription/subscribe', {
        plan_id: plan.server_id || plan.id,
        quote_id: quote.quote_id,
        payment_method: 'wallet',
      }, {
        headers: { 'Idempotency-Key': key },
      });

      setLoading(false);

      if (res?.data?.payment_required && res?.data?.authorization_url) {
        setPaystackUrl(res.data.authorization_url);
        setPaystackRef(res.data.reference);
        if (Platform.OS === 'web') {
          Linking.openURL(res.data.authorization_url);
        } else {
          setShowPaystackModal(true);
        }
        return;
      }

      subscriptionKeyRef.current.completed = true;
      const remainingBal = res?.data?.wallet?.available_balance ?? Math.max(0, userWallet - plan.price);
      setUserWallet(remainingBal);
      setActiveSubscription({
        status: 'active',
        planName: plan.name,
        planId: plan.id,
        daysRemaining: plan.durationDays,
        expiresAt: new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB'),
      });
      Alert.alert(
        'Pass Activated!',
        `Your ${plan.name} is now active for ${plan.durationDays} days.`,
        [{ text: 'Done', onPress: () => loadSubscriptionData() }]
      );
    } catch (err) {
      setLoading(false);
      const errData = err?.response?.data;
      if (errData?.insufficient_balance || errData?.credit_wallet) {
        Alert.alert(
          'Insufficient Wallet Balance',
          `Your wallet balance is ₦${userWallet.toLocaleString()}.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Wallet', onPress: () => navigation.navigate('DriverWallet', { initialTab: 'credit' }) }
          ]
        );
      } else {
        Alert.alert('Subscription Notice', errData?.message || 'Could not process subscription. Please try again.');
      }
    }
  };

  const handleSubscribe = (plan) => {
    Alert.alert(
      'Activate Partner Pass',
      `${plan.name} (${plan.durationDays} Days)\nServer-quoted NGN amount will be shown before confirmation.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Review & Confirm',
          onPress: () => executeSubscription(plan, 'wallet')
        },
      ]
    );
  };

  const handlePaystackNavChange = async (navState) => {
    const { url } = navState;
    if (!url) return;
    if (url.includes('/payments/callback') || url.includes('callback') || url.includes('success')) {
      setShowPaystackModal(false);
      setPaystackUrl(null);
      if (paystackRef) {
        try {
          await walletService.verifyPayment(paystackRef);
        } catch (e) {}
      }
      await loadSubscriptionData();
      Alert.alert('Payment Successful!', 'Your Partner Pass has been activated.');
    } else if (url.includes('cancel') || url.includes('failed')) {
      setShowPaystackModal(false);
      setPaystackUrl(null);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeStyles.screenBg }}>
      <HeaderBar
        navigation={navigation}
        showBack
        title="Partner Pass"
        subtitle="0% commission • Keep 100% earnings"
      />

      <ScrollView className="flex-1 px-4 pt-3 pb-10" showsVerticalScrollIndicator={false}>
        {/* Active Subscription Status Card (Null-Safe) */}
        {activeSubscription ? (
          <View
            style={{
              backgroundColor: isDark ? '#121927' : '#ecfdf5',
              borderColor: themeStyles.brandGreen,
              borderWidth: 1.5
            }}
            className="rounded-3xl p-4 mb-4 shadow-md"
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center flex-1 mr-2">
                <View className="w-10 h-10 rounded-2xl bg-emerald-500/20 items-center justify-center mr-3">
                  <Ionicons name="shield-checkmark" size={20} color={themeStyles.brandGreen} />
                </View>
                <View className="flex-1">
                  <Text style={{ color: themeStyles.brandGreen , letterSpacing: 0.5 }} className="text-[10px] font-bold uppercase">
                    ACTIVE PASS
                  </Text>
                  <Text style={{ color: themeStyles.primaryText }} className="text-base font-bold">
                    {activeSubscription.planName}
                  </Text>
                  <Text style={{ color: themeStyles.subText }} className="text-xs">
                    Valid until {activeSubscription.expiresAt}
                  </Text>
                </View>
              </View>
              <View className="items-end">
                <Text style={{ color: themeStyles.brandGreen }} className="text-xl font-black">
                  {activeSubscription.daysRemaining}d
                </Text>
                <Text style={{ color: themeStyles.subText }} className="text-[10px] uppercase">
                  Remaining
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View
            style={{
              backgroundColor: themeStyles.cardBg,
              borderColor: themeStyles.cardBorder,
              borderWidth: 1
            }}
            className="rounded-2xl p-4 mb-4 flex-row items-center justify-between"
          >
            <View className="flex-row items-center flex-1 mr-3">
              <View className="w-10 h-10 rounded-xl bg-emerald-500/15 items-center justify-center mr-3">
                <Ionicons name="card-outline" size={20} color={themeStyles.brandGreen} />
              </View>
              <View className="flex-1">
                <Text style={{ color: themeStyles.primaryText }} className="text-sm font-bold">
                  Keep 100% of Your Earnings
                </Text>
                <Text style={{ color: themeStyles.subText }} className="text-xs mt-0.5">
                  Activate a pass to receive live trips and hires with 0% commission.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('DriverWallet')}
              className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30"
            >
              <Text style={{ color: themeStyles.brandGreen }} className="text-xs font-bold">
                ₦{userWallet.toLocaleString()}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Category Switcher: With Car vs Without Car */}
        <View
          style={{ backgroundColor: themeStyles.cardBg, borderColor: themeStyles.cardBorder, borderWidth: 1 }}
          className="flex-row rounded-2xl p-1 mb-4"
        >
          <TouchableOpacity
            onPress={() => setPlanMode('without_car')}
            style={{
              backgroundColor: planMode === 'without_car' ? themeStyles.brandGreen : 'transparent'
            }}
            className="flex-1 py-2.5 rounded-xl items-center flex-row justify-center"
          >
            <Ionicons
              name="person"
              size={14}
              color={planMode === 'without_car' ? '#090d16' : themeStyles.subText}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{ color: planMode === 'without_car' ? '#090d16' : themeStyles.subText }}
              className="text-xs font-bold"
            >
              Driver Only
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setPlanMode('with_car')}
            style={{
              backgroundColor: planMode === 'with_car' ? themeStyles.brandGreen : 'transparent'
            }}
            className="flex-1 py-2.5 rounded-xl items-center flex-row justify-center"
          >
            <Ionicons
              name="car-sport"
              size={15}
              color={planMode === 'with_car' ? '#090d16' : themeStyles.subText}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{ color: planMode === 'with_car' ? '#090d16' : themeStyles.subText }}
              className="text-xs font-bold"
            >
              Driver with Car
            </Text>
          </TouchableOpacity>
        </View>

        {/* Plans List */}
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isSelected = selectedPlan === plan.id;
          return (
            <TouchableOpacity
              key={plan.id}
              activeOpacity={0.9}
              onPress={() => setSelectedPlan(plan.id)}
              style={{
                backgroundColor: themeStyles.cardBg,
                borderColor: isSelected ? themeStyles.brandGreen : themeStyles.cardBorder,
                borderWidth: isSelected ? 2 : 1
              }}
              className="rounded-3xl p-4 mb-3.5 shadow-sm"
            >
              <View className="flex-row justify-between items-start mb-2">
                <View className="flex-1 mr-2">
                  <View className="flex-row items-center flex-wrap mb-1">
                    <Text style={{ color: themeStyles.primaryText }} className="text-base font-bold mr-2">
                      {plan.name}
                    </Text>
                    {plan.popular && (
                      <View style={{ backgroundColor: themeStyles.brandGreen }} className="px-2 py-0.5 rounded-full">
                        <Text className="text-slate-950 text-[9px] font-bold uppercase">POPULAR</Text>
                      </View>
                    )}
                    {plan.bestValue && (
                      <View className="bg-amber-400 px-2 py-0.5 rounded-full">
                        <Text className="text-slate-950 text-[9px] font-bold uppercase">BEST VALUE</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ color: themeStyles.brandGreen }} className="text-xs font-semibold">
                    {plan.savingsLabel}
                  </Text>
                </View>

                <View className="items-end">
                  <Text style={{ color: themeStyles.primaryText }} className="text-xl font-black">
                    ₦{Number(plan.price || 0).toLocaleString()}
                  </Text>
                  <Text style={{ color: themeStyles.subText }} className="text-[10px]">
                    {plan.durationDays} {plan.durationDays === 1 ? 'Day' : 'Days'}
                  </Text>
                </View>
              </View>

              <Text style={{ color: themeStyles.subText }} className="text-xs mb-3">
                {plan.description}
              </Text>

              <View className="border-t border-slate-200 dark:border-slate-800 pt-2.5 mb-3">
                {(plan.features || []).map((feat, i) => (
                  <View key={i} className="flex-row items-center mb-1.5">
                    <Ionicons name="checkmark-circle" size={14} color={themeStyles.brandGreen} style={{ marginRight: 6 }} />
                    <Text style={{ color: themeStyles.primaryText }} className="text-xs flex-1">
                      {feat}
                    </Text>
                  </View>
                ))}
              </View>

              <TouchableOpacity
                onPress={() => handleSubscribe(plan)}
                disabled={loading}
                style={{
                  backgroundColor: isSelected ? themeStyles.brandGreen : (isDark ? '#1e293b' : '#e2e8f0')
                }}
                className="py-3 rounded-2xl items-center justify-center flex-row"
              >
                {loading && isSelected ? (
                  <ActivityIndicator size="small" color="#090d16" />
                ) : (
                  <>
                    <Ionicons
                      name="flash"
                      size={15}
                      color={isSelected ? '#090d16' : themeStyles.primaryText}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={{ color: isSelected ? '#090d16' : themeStyles.primaryText , letterSpacing: 0.6 }}
                      className="text-xs font-bold uppercase"
                    >
                      Activate {plan.name} • ₦{Number(plan.price || 0).toLocaleString()}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Paystack Checkout Modal */}
      <Modal
        visible={showPaystackModal}
        animationType="slide"
        onRequestClose={() => setShowPaystackModal(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: themeStyles.screenBg }}>
          <View
            style={{ borderBottomColor: themeStyles.cardBorder, borderBottomWidth: 1 }}
            className="px-4 py-3 flex-row items-center justify-between"
          >
            <View className="flex-row items-center">
              <Ionicons name="lock-closed" size={16} color={themeStyles.brandGreen} style={{ marginRight: 6 }} />
              <Text style={{ color: themeStyles.primaryText }} className="font-bold text-sm">
                Paystack Secure Checkout
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                setShowPaystackModal(false);
                setPaystackUrl(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15"
            >
              <Text className="text-rose-500 text-xs font-bold">Close</Text>
            </TouchableOpacity>
          </View>
          {paystackUrl ? (
            <WebView
              source={{ uri: paystackUrl }}
              onNavigationStateChange={handlePaystackNavChange}
              startInLoadingState
              renderLoading={() => (
                <View className="flex-1 items-center justify-center">
                  <ActivityIndicator size="large" color={themeStyles.brandGreen} />
                </View>
              )}
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
