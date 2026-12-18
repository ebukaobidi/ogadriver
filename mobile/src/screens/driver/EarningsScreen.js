import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Platform,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { authService, api, extractArray } from '../../api/api';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useCountry } from '../../context/CountryContext';
import { getPendingCommercialAction } from '../../services/eligibilityService';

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
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
        return;
      }
      await SecureStore.setItemAsync(key, value);
    } catch (e) {}
  },
};

const PRESET_CASHOUT_AMOUNTS = [5000, 10000, 25000, 50000];

export default function EarningsScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const { country: globalCountry, getBanksForCountry } = useCountry();

  const [earnings, setEarnings] = useState({
    this_week: 0,
    rides_earnings: 0,
    hire_earnings: 0,
    today_earnings: 0,
    month_earnings: 0,
    total_earnings: 0,
    wallet_balance: 0,
  });
  const [payoutHistory, setPayoutHistory] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  // Linked Bank Account State
  const [linkedBank, setLinkedBank] = useState(null);
  const [banksList, setBanksList] = useState([]);
  const [bankSearchQuery, setBankSearchQuery] = useState('');
  const [selectedBank, setSelectedBank] = useState(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [resolveError, setResolveError] = useState('');
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const [savingBank, setSavingBank] = useState(false);

  // Modals
  const [showLinkBankModal, setShowLinkBankModal] = useState(false);
  const [showCashoutModal, setShowCashoutModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('10000');
  const [withdrawing, setWithdrawing] = useState(false);
  const payoutAttemptRef = useRef(null);

  const currencySymbol = globalCountry?.symbol || '₦';

  const themeStyles = {
    screenBg: isDark ? '#090d16' : '#ffffff',
    cardBg: isDark ? '#121927' : '#f8fafc',
    cardBorder: isDark ? '#1e293b' : '#e2e8f0',
    titleText: isDark ? '#ffffff' : '#047857',
    primaryText: isDark ? '#ffffff' : '#0f172a',
    subText: isDark ? '#94a3b8' : '#64748b',
    heroCardBg: isDark ? '#00e588' : '#059669',
    heroTextColor: isDark ? '#090d16' : '#ffffff',
    heroSubTextColor: isDark ? '#044e39' : '#d1fae5',
    brandGreen: isDark ? '#00e588' : '#059669',
  };

  const fetchBanks = async (countryId) => {
    const cid = (countryId || globalCountry?.id || 'nigeria').toLowerCase();
    try {
      const res = await api.get(`/drivers/payout/banks?country=${cid}`).catch(() => null);
      if (res?.data?.data && res.data.data.length > 0) {
        setBanksList(res.data.data);
        if (!selectedBank) setSelectedBank(res.data.data[0]);
        return;
      }
    } catch (e) {}
    const fallback = getBanksForCountry ? getBanksForCountry(cid) : [];
    setBanksList(fallback);
    if (fallback.length > 0 && !selectedBank) setSelectedBank(fallback[0]);
  };

  const fetchEarningsAndBank = async () => {
    try {
      let localBank = null;
      const stored = await Storage.getItemAsync('driver_saved_bank_accounts');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].accountNumber) {
            localBank = parsed[0];
            setLinkedBank(localBank);
          }
        } catch (e) {}
      }

      const [meRes, walletRes, historyRes] = await Promise.all([
        api.get('/auth/me').catch(() => null),
        api.get('/wallet').catch(() => null),
        api.get('/drivers/payout/history').catch(() => null),
      ]);

      const liveUser = meRes?.data?.user || (await authService.getUser().catch(() => null));
      if (liveUser) {
        await Storage.setItemAsync('user', JSON.stringify(liveUser));
      }

      const driverId = liveUser?.driver_id || liveUser?.driver?.id;
      if (driverId) {
        const summaryRes = await api.get(`/drivers/${driverId}/earnings-summary`).catch(() => null);
        if (summaryRes?.data?.data) {
          const sData = summaryRes.data.data;
          setEarnings((prev) => ({
            ...prev,
            ...sData,
          }));
          if (!localBank && sData.account_number && sData.bank_name) {
            const dbBank = {
              id: 'db_primary',
              bankName: sData.bank_name,
              bankCode: sData.bank_code || '058',
              accountNumber: sData.account_number,
              accountName: sData.account_name || liveUser?.name || '',
            };
            setLinkedBank(dbBank);
            await Storage.setItemAsync('driver_saved_bank_accounts', JSON.stringify([dbBank]));
            localBank = dbBank;
          }
        }
      }

      if (walletRes?.data) {
        const wData = walletRes.data.wallet || walletRes.data.data || walletRes.data;
        const avail = parseFloat(wData?.available_balance ?? wData?.balance ?? 0) || 0;
        setEarnings((prev) => ({ ...prev, wallet_balance: avail }));
      }

      if (historyRes?.data?.data) {
        setPayoutHistory(extractArray(historyRes.data.data));
      }

      if (!localBank && liveUser?.account_number && liveUser?.bank_name) {
        const uBank = {
          id: 'user_primary',
          bankName: liveUser.bank_name,
          bankCode: liveUser.bank_code || '058',
          accountNumber: liveUser.account_number,
          accountName: liveUser.account_name || liveUser.name || '',
        };
        setLinkedBank(uBank);
        await Storage.setItemAsync('driver_saved_bank_accounts', JSON.stringify([uBank]));
      }
    } catch (error) {
      console.log('Error fetching earnings:', error);
    }
  };

  useEffect(() => {
    fetchBanks(globalCountry?.id);
    fetchEarningsAndBank();
    const unsubscribe = navigation?.addListener
      ? navigation.addListener('focus', () => {
          fetchEarningsAndBank();
        })
      : undefined;
    return unsubscribe;
  }, [navigation, globalCountry]);

  useEffect(() => {
    const restorePending = async () => {
      const routePending = route?.params?.pendingCommercialAction;
      if (!routePending) return;
      const user = await authService.getCurrentUser().catch(() => null);
      const accountId = user?.id || user?.user?.id || null;
      if (!accountId || String(routePending.accountId) !== String(accountId)) return;
      const pending = await getPendingCommercialAction(accountId);
      if (!pending) return;
      Alert.alert(
        'Action Ready',
        'Your original action is available. Return to review the refreshed quote and confirm it explicitly.',
        [{
          text: 'Continue',
          onPress: () => navigation.navigate(pending.returnScreen || 'DriverJobs', {
            pendingCommercialAction: pending,
            refreshAuthoritativeQuote: true,
          }),
        }, { text: 'Not Now', style: 'cancel' }]
      );
    };
    restorePending();
  }, [route?.params?.pendingCommercialAction]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchEarningsAndBank();
    setRefreshing(false);
  };

  // Automated NUBAN Resolution & Instant Auto-Save when 10 digits are entered
  const triggerAutomatedResolution = async (accNum, bankObj) => {
    const cleanNum = String(accNum || '').replace(/[^0-9]/g, '');
    setAccountNumber(cleanNum);
    setResolveError('');

    const targetBank = bankObj || selectedBank;
    if (cleanNum.length < 10) {
      setAccountName('');
      return;
    }

    if (!targetBank) {
      setResolveError('Please select your bank above first.');
      return;
    }

    try {
      setResolvingAccount(true);
      const res = await api.post('/drivers/payout/resolve', {
        account_number: cleanNum,
        bank_code: targetBank.code,
        bank_name: targetBank.name,
        save_account: true,
        country: globalCountry?.id || 'nigeria',
      });

      const resolvedName = res?.data?.data?.account_name;
      if (resolvedName) {
        setAccountName(resolvedName);
        setResolveError('');

        // Automatically persist to backend & local storage
        const newBankObj = {
          id: `acc_${Date.now()}`,
          payoutDestinationId: res?.data?.data?.payout_destination_id || null,
          bankName: targetBank.name,
          bankCode: targetBank.code,
          accountNumber: res?.data?.data?.account_number_last4
            ? `••••${res.data.data.account_number_last4}`
            : '',
          accountName: resolvedName,
          country: globalCountry?.id || 'nigeria',
          isDefault: true,
        };
        setLinkedBank(newBankObj);
        await Storage.setItemAsync('driver_saved_bank_accounts', JSON.stringify([newBankObj]));
      } else {
        setAccountName('');
        setResolveError('Could not verify account number with selected bank.');
      }
    } catch (err) {
      setAccountName('');
      setResolveError(
        err.response?.data?.message || 'Account verification failed. Check the 10-digit account number and bank.'
      );
    } finally {
      setResolvingAccount(false);
    }
  };

  const handleSelectBankInModal = (bank) => {
    setSelectedBank(bank);
    if (accountNumber.length === 10) {
      triggerAutomatedResolution(accountNumber, bank);
    }
  };

  const handleConfirmLinkBank = async () => {
    if (!selectedBank) {
      Alert.alert('Select Bank', 'Please select your bank from the list.');
      return;
    }
    if (accountNumber.length < 10) {
      Alert.alert('Account Number', 'Please enter your 10-digit NUBAN bank account number.');
      return;
    }
    if (!accountName) {
      await triggerAutomatedResolution(accountNumber, selectedBank);
      return;
    }

    try {
      setSavingBank(true);
      const savedObj = {
        id: `acc_${Date.now()}`,
        payoutDestinationId: linkedBank?.payoutDestinationId || null,
        bankName: selectedBank.name,
        bankCode: selectedBank.code,
        accountNumber,
        accountName,
        country: globalCountry?.id || 'nigeria',
        isDefault: true,
      };

      const handleCashout = async () => {
        if (!linkedBank?.payoutDestinationId) {
          Alert.alert('Verified Bank Required', 'Resolve a bank account with the provider before requesting a payout.');
          return;
        }
        const amount = Number(withdrawAmount);
        if (!Number.isFinite(amount) || amount < 1000) {
          Alert.alert('Invalid Amount', 'Minimum payout is ₦1,000.');
          return;
        }
        const priorAttempt = payoutAttemptRef.current;
        const sameUnresolvedAttempt = priorAttempt
          && !priorAttempt.completed
          && priorAttempt.amount === amount
          && priorAttempt.destinationId === linkedBank.payoutDestinationId;
        const idempotencyKey = sameUnresolvedAttempt
          ? priorAttempt.key
          : `MOBILE_PAYOUT_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        if (!sameUnresolvedAttempt) {
          payoutAttemptRef.current = {
            amount,
            destinationId: linkedBank.payoutDestinationId,
            key: idempotencyKey,
            completed: false,
          };
        }
        try {
          setWithdrawing(true);
          const res = await api.post('/drivers/payout/request', {
            amount,
            payout_destination_id: linkedBank.payoutDestinationId,
          }, {
            headers: { 'Idempotency-Key': idempotencyKey },
          });
          if (payoutAttemptRef.current) payoutAttemptRef.current.completed = true;
          setShowCashoutModal(false);
          Alert.alert(
            'Payout Pending',
            res?.data?.payout_status === 'pending_reconciliation'
              ? 'Funds are reserved pending provider reconciliation.'
              : 'Payout request has been recorded.'
          );
          await fetchEarningsAndBank();
        } catch (err) {
          Alert.alert('Payout Rejected', err.response?.data?.message || err.response?.data?.error_code || 'Unable to reserve payout.');
        } finally {
          setWithdrawing(false);
        }
      };
      setLinkedBank(savedObj);
      await Storage.setItemAsync('driver_saved_bank_accounts', JSON.stringify([savedObj]));
      setShowLinkBankModal(false);
      Alert.alert('Bank Linked', `${selectedBank.name} (${accountNumber} • ${accountName}) is now linked for automated payouts.`);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Could not save bank account.');
    } finally {
      setSavingBank(false);
    }
  };

  const openConversations = () => {
    try {
      navigation.navigate('Home', { screen: 'Conversations' });
    } catch (e) {
      try {
        navigation.navigate('Profile', { screen: 'Conversations' });
      } catch (err) {}
    }
  };

  const filteredBanks = (banksList || []).filter((b) => {
    const q = (bankSearchQuery || '').toLowerCase().trim();
    if (!q) return true;
    return (b.name || '').toLowerCase().includes(q) || (b.code || '').toLowerCase().includes(q);
  });

  const daysOfWeek = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeStyles.screenBg }}>
      {/* Top Navigation Bar */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={{ color: themeStyles.titleText, fontSize: 24, fontWeight: '700' }} numberOfLines={1}>
            Earnings
          </Text>
          <Text style={{ color: themeStyles.subText, fontSize: 12, marginTop: 1 }} numberOfLines={1}>
            0% Commission • Automated Bank Payouts
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity
            onPress={openConversations}
            style={{
              backgroundColor: themeStyles.cardBg,
              borderColor: themeStyles.cardBorder,
              borderWidth: 1,
              width: 38,
              height: 38,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={themeStyles.brandGreen} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12 }}
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={themeStyles.heroCardBg} />}
      >
        {/* Hero Card — Weekly Earnings */}
        <View
          style={{
            backgroundColor: themeStyles.heroCardBg,
            borderRadius: 24,
            padding: 20,
            marginBottom: 16,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: themeStyles.heroSubTextColor, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 }} numberOfLines={1}>
              This Week ({globalCountry?.currency || 'NGN'})
            </Text>
          </View>

          <Text style={{ color: themeStyles.heroTextColor, fontSize: 36, fontWeight: '900', marginTop: 6, marginBottom: 20 }} numberOfLines={1} adjustsFontSizeToFit>
            {currencySymbol}{Number(earnings.this_week || 0).toLocaleString()}
          </Text>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 }}>
            {daysOfWeek.map((day, idx) => (
              <Text key={idx} style={{ color: themeStyles.heroTextColor, fontSize: 12, fontWeight: '700' }}>
                {day}
              </Text>
            ))}
          </View>
        </View>

        {/* Breakdown Row — Rides vs Hire Contracts */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
          <TouchableOpacity
            onPress={() => navigation.navigate('Home')}
            style={{
              flex: 1,
              backgroundColor: themeStyles.cardBg,
              borderColor: themeStyles.cardBorder,
              borderWidth: 1,
              borderRadius: 20,
              padding: 16,
              marginRight: 6,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ color: themeStyles.subText, fontSize: 12 }}>Rides</Text>
              <Ionicons name="car-sport-outline" size={15} color={themeStyles.brandGreen} />
            </View>
            <Text style={{ color: themeStyles.primaryText, fontSize: 20, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>
              {currencySymbol}{Number(earnings.rides_earnings || 0).toLocaleString()}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('Jobs')}
            style={{
              flex: 1,
              backgroundColor: themeStyles.cardBg,
              borderColor: themeStyles.cardBorder,
              borderWidth: 1,
              borderRadius: 20,
              padding: 16,
              marginLeft: 6,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ color: themeStyles.subText, fontSize: 12 }}>Hire Contracts</Text>
              <Ionicons name="briefcase-outline" size={15} color={themeStyles.brandGreen} />
            </View>
            <Text style={{ color: themeStyles.primaryText, fontSize: 20, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>
              {currencySymbol}{Number(earnings.hire_earnings || 0).toLocaleString()}
            </Text>
          </TouchableOpacity>
        </View>

        {/* LINKED PAYOUT BANK — TWO-LINE STYLE */}
        <View
          style={{
            backgroundColor: themeStyles.cardBg,
            borderColor: themeStyles.cardBorder,
            borderWidth: 1,
            borderRadius: 18,
            paddingHorizontal: 16,
            paddingVertical: 14,
            marginBottom: 14,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12 }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                backgroundColor: isDark ? 'rgba(0, 229, 136, 0.12)' : '#ecfdf5',
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 12,
                flexShrink: 0,
              }}
            >
              <Ionicons name="business" size={20} color={themeStyles.brandGreen} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{ color: themeStyles.primaryText, fontSize: 14, fontWeight: '700' }}
                numberOfLines={1}
              >
                {linkedBank ? linkedBank.bankName : 'Linked Payout Bank'}
              </Text>
              <Text
                style={{
                  color: linkedBank ? themeStyles.brandGreen : themeStyles.subText,
                  fontSize: 12,
                  marginTop: 2,
                  fontWeight: linkedBank ? '600' : '400',
                }}
                numberOfLines={1}
              >
                {linkedBank
                  ? `${linkedBank.accountNumber} • ${linkedBank.accountName}`
                  : 'Tap to link bank account for direct payouts'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => {
              if (linkedBank) {
                setAccountNumber(linkedBank.accountNumber || '');
                setAccountName(linkedBank.accountName || '');
              }
              setShowLinkBankModal(true);
            }}
            style={{
              backgroundColor: isDark ? 'rgba(0, 229, 136, 0.15)' : '#ecfdf5',
              borderColor: themeStyles.brandGreen,
              borderWidth: 1,
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 10,
              flexShrink: 0,
            }}
            activeOpacity={0.7}
          >
            <Text style={{ color: themeStyles.brandGreen, fontSize: 12, fontWeight: '700' }}>
              {linkedBank ? 'Change Bank' : '+ Link Bank'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Subscription Info Banner */}
        <View
          style={{
            backgroundColor: isDark ? 'rgba(0, 229, 136, 0.08)' : 'rgba(5, 150, 105, 0.08)',
            borderColor: isDark ? 'rgba(0, 229, 136, 0.25)' : 'rgba(5, 150, 105, 0.25)',
            borderWidth: 1,
            borderRadius: 16,
            padding: 14,
            flexDirection: 'row',
            alignItems: 'center',
            marginBottom: 18,
          }}
        >
          <Ionicons name="shield-checkmark" size={18} color={themeStyles.heroCardBg} style={{ marginRight: 8 }} />
          <Text style={{ color: themeStyles.primaryText, fontSize: 12, flex: 1 }}>
            You keep 100% of your earnings — OgaDriver charges a flat subscription, never commission.
          </Text>
        </View>

        {/* Recent Payouts History */}
        {payoutHistory.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            <Text style={{ color: themeStyles.primaryText, fontSize: 14, fontWeight: '700', marginBottom: 10 }}>
              Recent Bank Payouts
            </Text>
            {payoutHistory.slice(0, 5).map((item, idx) => (
              <View
                key={item.id || idx}
                style={{
                  backgroundColor: themeStyles.cardBg,
                  borderColor: themeStyles.cardBorder,
                  borderWidth: 1,
                  borderRadius: 16,
                  padding: 14,
                  marginBottom: 8,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={{ color: themeStyles.primaryText, fontSize: 13, fontWeight: '700' }}>
                    {item.bank_name} ({item.account_number})
                  </Text>
                  <Text style={{ color: themeStyles.subText, fontSize: 11, marginTop: 2 }}>
                    {item.account_name} • {String(item.status || 'processing').toUpperCase()}
                  </Text>
                </View>
                <Text style={{ color: themeStyles.brandGreen, fontSize: 14, fontWeight: '800' }}>
                  {currencySymbol}{Number(item.amount || 0).toLocaleString()}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* ─── MODAL 1: AUTOMATED LINK BANK ACCOUNT ─── */}
      <Modal
        visible={showLinkBankModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLinkBankModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.75)' }}
        >
          <View
            style={{
              backgroundColor: isDark ? '#121927' : '#ffffff',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
              borderTopWidth: 1,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              padding: 22,
              paddingBottom: Math.max(insets.bottom, 22),
              maxHeight: '88%',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <View>
                <Text style={{ color: themeStyles.primaryText, fontSize: 18, fontWeight: '800' }}>
                  Link Bank Account
                </Text>
                <Text style={{ color: themeStyles.subText, fontSize: 12 }}>
                  Select your bank and enter your 10-digit account number
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowLinkBankModal(false)}>
                <Ionicons name="close-circle" size={26} color={themeStyles.subText} />
              </TouchableOpacity>
            </View>

            {/* Search Bank Input */}
            <TextInput
              value={bankSearchQuery}
              onChangeText={setBankSearchQuery}
              placeholder="Search bank (e.g. GTBank, Access, Zenith, OPay, Moniepoint)..."
              placeholderTextColor="#64748b"
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
                borderWidth: 1,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                color: themeStyles.primaryText,
                fontSize: 13,
                marginBottom: 10,
              }}
            />

            {/* Scrollable Bank List */}
            <ScrollView
              nestedScrollEnabled
              style={{
                maxHeight: 165,
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
                borderWidth: 1,
                borderRadius: 14,
                marginBottom: 14,
              }}
            >
              {filteredBanks.map((b) => {
                const isSelected = selectedBank?.code === b.code;
                return (
                  <TouchableOpacity
                    key={b.code}
                    onPress={() => handleSelectBankInModal(b)}
                    style={{
                      backgroundColor: isSelected ? 'rgba(16,185,129,0.16)' : 'transparent',
                      borderBottomColor: isDark ? '#1e293b' : '#e2e8f0',
                      borderBottomWidth: 1,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text
                      style={{
                        color: isSelected ? themeStyles.brandGreen : themeStyles.primaryText,
                        fontSize: 13,
                        fontWeight: isSelected ? '700' : '500',
                      }}
                    >
                      {b.name}
                    </Text>
                    {isSelected && <Ionicons name="checkmark-circle" size={18} color={themeStyles.brandGreen} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* 10-Digit Account Number Input */}
            <Text style={{ color: themeStyles.subText, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>
              10-Digit NUBAN Account Number
            </Text>
            <View
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: accountName ? themeStyles.brandGreen : (isDark ? '#1e293b' : '#cbd5e1'),
                borderWidth: 1,
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 12,
                flexDirection: 'row',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <TextInput
                value={accountNumber}
                onChangeText={(txt) => triggerAutomatedResolution(txt, selectedBank)}
                placeholder="0123456789"
                placeholderTextColor="#64748b"
                keyboardType="numeric"
                maxLength={10}
                style={{
                  color: themeStyles.primaryText,
                  flex: 1,
                  fontSize: 16,
                  fontWeight: '700',
                  letterSpacing: 1,
                }}
              />
              {resolvingAccount && <ActivityIndicator size="small" color={themeStyles.brandGreen} />}
            </View>

            {/* Verified Account Holder Badge */}
            {accountName ? (
              <View
                style={{
                  backgroundColor: 'rgba(16,185,129,0.12)',
                  borderColor: themeStyles.brandGreen,
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 12,
                  marginBottom: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <Ionicons name="checkmark-circle" size={18} color={themeStyles.brandGreen} style={{ marginRight: 8 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: themeStyles.subText, fontSize: 10, textTransform: 'uppercase', fontWeight: '700' }}>
                    Verified Account Holder
                  </Text>
                  <Text style={{ color: themeStyles.primaryText, fontSize: 13, fontWeight: '800', marginTop: 1 }}>
                    {accountName}
                  </Text>
                </View>
              </View>
            ) : null}

            {resolveError ? (
              <View
                style={{
                  backgroundColor: 'rgba(239,68,68,0.12)',
                  borderColor: '#ef4444',
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 10,
                  marginBottom: 12,
                }}
              >
                <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: '600' }}>{resolveError}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              onPress={handleConfirmLinkBank}
              disabled={savingBank || resolvingAccount}
              style={{
                backgroundColor: themeStyles.brandGreen,
                paddingVertical: 15,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: savingBank || resolvingAccount ? 0.7 : 1,
              }}
            >
              {savingBank ? (
                <ActivityIndicator color="#090d16" />
              ) : (
                <Text style={{ color: '#090d16', fontWeight: '800', fontSize: 14, textTransform: 'uppercase' }}>
                  {accountName ? 'Save & Link Bank Account' : 'Verify & Link Bank Account'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
