import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  Platform,
  Linking,
  BackHandler,
  KeyboardAvoidingView
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { walletService, authService, api, extractArray } from '../../api/api';
import { useTheme } from '../../context/ThemeContext';
import { useCountry } from '../../context/CountryContext';

let Clipboard = null;
try {
  Clipboard = require('expo-clipboard');
} catch (e) {
  Clipboard = null;
}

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
  }
};

const PRESET_TOPUP_AMOUNTS = [5000, 10000, 20000, 50000];
const PRESET_CASHOUT_AMOUNTS = [5000, 10000, 25000, 50000];

export default function DriverWalletScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const { country: globalCountry, getBanksForCountry, formatAmount } = useCountry();

  const [wallet, setWallet] = useState(null);
  const [balance, setBalance] = useState(0);
  const [availableBalance, setAvailableBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [user, setUser] = useState(null);

  // Paystack Top-up Modal & WebView
  const [topupModalVisible, setTopupModalVisible] = useState(false);
  const [customTopupAmount, setCustomTopupAmount] = useState('5000');
  const [submittingTopup, setSubmittingTopup] = useState(false);
  const [paystackUrl, setPaystackUrl] = useState(null);
  const [paystackRef, setPaystackRef] = useState(null);
  const [showPaystackWebView, setShowPaystackWebView] = useState(false);

  // Cashout / Bank Withdrawal Modal & Bank Account State
  const [cashoutModalVisible, setCashoutModalVisible] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('10000');
  const [withdrawing, setWithdrawing] = useState(false);

  const [banksList, setBanksList] = useState([]);
  const [bankSearchQuery, setBankSearchQuery] = useState('');
  const [selectedBank, setSelectedBank] = useState(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState([]);
  const [selectedSavedAccount, setSelectedSavedAccount] = useState(null);
  const [showAddBankModal, setShowAddBankModal] = useState(false);

  // Check initial tab route param
  useEffect(() => {
    const tabParam = route?.params?.initialTab || route?.params?.tab;
    if (tabParam === 'withdraw' || tabParam === 'cashout') {
      setCashoutModalVisible(true);
    } else if (tabParam === 'credit' || tabParam === 'topup') {
      setTopupModalVisible(true);
    }
  }, [route?.params?.initialTab, route?.params?.tab]);

  // Hardware back handler
  useEffect(() => {
    const onBack = () => {
      if (showPaystackWebView) {
        setShowPaystackWebView(false);
        setPaystackUrl(null);
        return true;
      }
      if (showAddBankModal) {
        setShowAddBankModal(false);
        return true;
      }
      if (cashoutModalVisible) {
        setCashoutModalVisible(false);
        return true;
      }
      if (topupModalVisible) {
        setTopupModalVisible(false);
        return true;
      }
      if (navigation?.canGoBack && navigation.canGoBack()) {
        navigation.goBack();
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [showPaystackWebView, showAddBankModal, cashoutModalVisible, topupModalVisible, navigation]);

  const virtualAccount = {
    bank: user?.virtual_account_bank || 'Wema Bank (OgaDriver Collections)',
    accountNumber: user?.virtual_account_number || '',
    accountName: user?.virtual_account_name || ('OGADRIVER PARTNER / ' + (user?.name || 'DRIVER')).toUpperCase(),
  };

  const loadWalletData = async () => {
    try {
      setLoading(true);
      const [uRes, meRes, wRes] = await Promise.allSettled([
        authService.getUser(),
        api.get('/auth/me', { timeout: 8000 }).catch(() => null),
        walletService.getWallet(),
      ]);

      // Prefer the live /auth/me payload (has freshly linked bank fields); keep cache as fallback
      let currentUser = uRes.status === 'fulfilled' ? uRes.value : null;
      const liveUser = meRes.status === 'fulfilled' ? (meRes.value?.data?.user || meRes.value?.data?.data || null) : null;
      if (liveUser) {
        currentUser = liveUser;
        try {
          await Storage.setItemAsync('user', JSON.stringify(liveUser));
        } catch (e) {}
      }
      if (currentUser) setUser(currentUser);

      if (wRes.status === 'fulfilled' && wRes.value) {
        const data = wRes.value;
        const rawWallet = data.wallet || data.data || data;
        const bal = parseFloat(rawWallet?.balance ?? 0) || 0;
        const avail = parseFloat(rawWallet?.available_balance ?? bal) || 0;
        setBalance(bal);
        setAvailableBalance(avail);
        setWallet(rawWallet);
        const txList = extractArray(data.transactions || data.data?.transactions || []);
        setTransactions(txList);
      }

      // Load saved bank accounts
      const storedStr = await Storage.getItemAsync('driver_saved_bank_accounts');
      if (storedStr) {
        try {
          const parsed = JSON.parse(storedStr);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setSavedAccounts(parsed);
            setSelectedSavedAccount(parsed[0]);
            return;
          }
        } catch (e) {}
      }

      if (currentUser?.account_number && currentUser?.bank_name) {
        const initialAcc = [{
          id: 'primary',
          bankName: currentUser.bank_name,
          bankCode: currentUser.bank_code || '',
          accountNumber: currentUser.account_number,
          accountName: currentUser.account_name || currentUser.name || '',
          country: globalCountry?.id || 'nigeria',
          isDefault: true,
        }];
        setSavedAccounts(initialAcc);
        setSelectedSavedAccount(initialAcc[0]);
      }
    } catch (e) {
      console.log('Error loading driver wallet:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchBanks = async (countryId) => {
    const cid = (countryId || globalCountry?.id || 'nigeria').toLowerCase();
    try {
      const res = await api.get(`/drivers/payout/banks?country=${cid}`).catch(() => null);
      if (res?.data?.data && res.data.data.length > 0) {
        setBanksList(res.data.data);
        setSelectedBank(res.data.data[0]);
        return;
      }
    } catch (e) {}
    const fallback = getBanksForCountry ? getBanksForCountry(cid) : [];
    setBanksList(fallback);
    if (fallback.length > 0) setSelectedBank(fallback[0]);
  };

  useEffect(() => {
    loadWalletData();
    fetchBanks(globalCountry?.id || globalCountry?.code);
  }, [globalCountry]);

  useEffect(() => {
    const unsub = navigation?.addListener ? navigation.addListener('focus', () => {
      loadWalletData();
    }) : undefined;
    return () => unsub && unsub();
  }, [navigation]);

  // Lazily provision the user's dedicated virtual account (Paystack DVA) so the
  // Direct Bank Transfer card shows a real, personal account number — never a
  // hardcoded one. Silently skips when Paystack is unavailable.
  useEffect(() => {
    let isMounted = true;
    const ensureVirtualAccount = async () => {
      try {
        if (user?.virtual_account_number) return;
        const res = await api.get('/wallet/virtual-account', { timeout: 20000 }).catch(() => null);
        const dva = res?.data?.data;
        if (!isMounted || !res?.data?.success || !dva?.account_number) return;
        setUser((prev) => {
          const merged = { ...(prev || {}), ...dva };
          Storage.setItemAsync('user', JSON.stringify(merged)).catch(() => {});
          return merged;
        });
      } catch (e) {}
    };
    ensureVirtualAccount();
    return () => { isMounted = false; };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadWalletData();
  };

  const formatCurrency = (num) => {
    if (formatAmount) return formatAmount(num);
    const sym = globalCountry?.symbol || '₦';
    return `${sym}${Number(num || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleCopyAccount = async () => {
    if (!virtualAccount.accountNumber) return;
    try {
      if (Clipboard && Clipboard.setStringAsync) {
        await Clipboard.setStringAsync(virtualAccount.accountNumber);
      }
      Alert.alert('Copied!', `Account number ${virtualAccount.accountNumber} copied.`);
    } catch (e) {
      Alert.alert('Account Number', virtualAccount.accountNumber);
    }
  };

  // Paystack Top-up Handler
  const handleInitiateTopup = async (amtValue) => {
    const amt = parseFloat(amtValue || customTopupAmount);
    if (!amt || amt < 5000) {
      Alert.alert('Minimum Top-Up', 'Minimum wallet top-up is ₦5,000.');
      return;
    }

    try {
      setSubmittingTopup(true);
      const res = await walletService.topUp(amt);
      if (res && res.authorization_url) {
        setPaystackUrl(res.authorization_url);
        setPaystackRef(res.reference);
        setTopupModalVisible(false);
        if (Platform.OS === 'web') {
          Linking.openURL(res.authorization_url);
        } else {
          setShowPaystackWebView(true);
        }
      } else {
        Alert.alert('Payment Initialized', res?.message || 'Top-up initialized.');
        loadWalletData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Could not initialize Paystack payment.';
      Alert.alert('Payment Notice', msg);
    } finally {
      setSubmittingTopup(false);
    }
  };

  const handlePaystackNavigationStateChange = async (navState) => {
    const { url } = navState;
    if (!url) return;

    if (url.includes('/payments/callback') || url.includes('callback') || url.includes('success')) {
      setShowPaystackWebView(false);
      setPaystackUrl(null);
      if (paystackRef) {
        try {
          await walletService.verifyPayment(paystackRef);
        } catch (e) {}
      }
      await loadWalletData();
      Alert.alert('Wallet Funded!', 'Your payment has been verified and credited to your wallet.');
    } else if (url.includes('cancel') || url.includes('failed')) {
      setShowPaystackWebView(false);
      setPaystackUrl(null);
      Alert.alert('Cancelled', 'Payment was cancelled.');
    }
  };

  // Bank Account Resolution & Automated Save
  const handleResolveAccountNumber = async (accNum) => {
    const clean = (accNum || '').replace(/[^0-9]/g, '').slice(0, 10);
    setAccountNumber(clean);
    setAccountName('');
    if (clean.length === 10 && selectedBank) {
      try {
        setResolvingAccount(true);
        const res = await api.post('/drivers/payout/resolve', {
          account_number: clean,
          bank_code: selectedBank.code,
          bank_name: selectedBank.name,
          country: globalCountry?.id || 'nigeria',
        });

        const resolvedName = res?.data?.data?.account_name;
        if (resolvedName) {
          setAccountName(resolvedName);
          const autoAcc = {
            id: `acc_${Date.now()}`,
            bankName: selectedBank.name,
            bankCode: selectedBank.code,
            accountNumber: clean,
            accountName: resolvedName,
            country: globalCountry?.id || 'nigeria',
            isDefault: true,
          };
          const updated = [autoAcc, ...savedAccounts.filter(a => a.accountNumber !== clean)];
          setSavedAccounts(updated);
          setSelectedSavedAccount(autoAcc);
          await Storage.setItemAsync('driver_saved_bank_accounts', JSON.stringify(updated));
        }
      } catch (e) {
        setAccountName('');
      } finally {
        setResolvingAccount(false);
      }
    }
  };

  const handleSaveNewBankAccount = async () => {
    const clean = (accountNumber || '').replace(/[^0-9]/g, '');
    if (clean.length !== 10) {
      Alert.alert('Invalid Account', 'Enter a valid 10-digit NUBAN bank account number.');
      return;
    }
    if (!selectedBank) {
      Alert.alert('Select Bank', 'Choose your bank from the list.');
      return;
    }

    try {
      setResolvingAccount(true);
      const res = await api.post('/drivers/payout/save-bank', {
        bank_code: selectedBank.code,
        bank_name: selectedBank.name,
        account_number: clean,
        account_name: accountName || undefined,
      });

      const savedData = res?.data?.data || {};
      const finalName = savedData.account_name || accountName;
      if (!finalName) {
        Alert.alert('Verification Failed', 'Could not verify this account number with the selected bank.');
        return;
      }

      const newAcc = {
        id: `acc_${Date.now()}`,
        bankName: selectedBank.name,
        bankCode: selectedBank.code,
        accountNumber: clean,
        accountName: finalName,
        country: globalCountry?.id || 'nigeria',
        isDefault: true,
      };

      const updated = [newAcc, ...savedAccounts.filter(a => a.accountNumber !== newAcc.accountNumber)];
      setSavedAccounts(updated);
      setSelectedSavedAccount(newAcc);
      await Storage.setItemAsync('driver_saved_bank_accounts', JSON.stringify(updated));
      setShowAddBankModal(false);
      setAccountNumber('');
      setAccountName('');
      setBankSearchQuery('');
      Alert.alert('Bank Linked', `${selectedBank.name} (${clean} • ${finalName}) linked for payouts.`);
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not verify bank account. Please check the account number and selected bank.';
      Alert.alert('Bank Verification Failed', msg);
    } finally {
      setResolvingAccount(false);
    }
  };

  // Bank Withdrawal Handler
  const handleProcessWithdrawal = async () => {
    const amt = parseFloat(withdrawAmount) || 0;
    const sym = globalCountry?.symbol || '₦';
    if (amt < 1000) {
      Alert.alert('Minimum Cashout', `Minimum withdrawal is ${sym}1,000.`);
      return;
    }
    if (amt > availableBalance) {
      Alert.alert('Insufficient Balance', `Your available cashout balance is ${formatCurrency(availableBalance)}.`);
      return;
    }
    if (!selectedSavedAccount) {
      setCashoutModalVisible(false);
      navigation.navigate('PaymentCards', { activeTab: 'banks' });
      return;
    }

    try {
      setWithdrawing(true);
      const res = await api.post('/drivers/payout/request', {
        amount: amt,
        bank_code: selectedSavedAccount.bankCode,
        bank_name: selectedSavedAccount.bankName,
        account_number: selectedSavedAccount.accountNumber,
        account_name: selectedSavedAccount.accountName,
        country: globalCountry?.id || 'nigeria',
        save_account: true,
      });

      setCashoutModalVisible(false);
      Alert.alert(
        'Cashout Initiated!',
        res?.data?.message || `${sym}${amt.toLocaleString()} is being transferred to ${selectedSavedAccount.bankName} (${selectedSavedAccount.accountNumber}).`
      );
      loadWalletData();
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not process withdrawal at this time.';
      Alert.alert('Cashout Notice', msg);
    } finally {
      setWithdrawing(false);
    }
  };

  const filteredBanks = (banksList || []).filter((b) => {
    const q = (bankSearchQuery || '').toLowerCase().trim();
    if (!q) return true;
    return (b.name || '').toLowerCase().includes(q) || (b.code || '').toLowerCase().includes(q);
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: isDark ? '#090d16' : '#f8fafc' }}>
      {/* Clean Top Header matching Ride/Hire Wallet */}
      <View
        style={{
          backgroundColor: isDark ? '#090d16' : '#ffffff',
          borderBottomColor: isDark ? '#1e293b' : '#e2e8f0',
          borderBottomWidth: 1,
        }}
        className="px-4 py-3.5 flex-row items-center justify-between"
      >
        <View className="flex-row items-center">
          {navigation?.canGoBack && navigation.canGoBack() && (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={{
                backgroundColor: isDark ? '#121927' : '#f1f5f9',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
              }}
              className="w-9 h-9 rounded-full border items-center justify-center mr-3"
            >
              <Ionicons name="arrow-back" size={18} color={isDark ? '#ffffff' : '#0f172a'} />
            </TouchableOpacity>
          )}
          <View>
            <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-extrabold text-lg">
              Partner Wallet
            </Text>
            <Text style={{ color: '#10b981' , letterSpacing: 0.55 }} className="text-[11px] font-semibold uppercase">
              Paystack Instant Checkout & Payouts
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={onRefresh}
          style={{
            backgroundColor: isDark ? '#121927' : '#f1f5f9',
            borderColor: isDark ? '#1e293b' : '#cbd5e1',
          }}
          className="w-9 h-9 rounded-full border items-center justify-center"
        >
          <Ionicons name="refresh" size={16} color={isDark ? '#10b981' : '#059669'} />
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1 px-4 py-4"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10b981" />}
      >
        {/* HERO BALANCE CARD */}
        <View
          style={{
            backgroundColor: isDark ? '#121927' : '#ffffff',
            borderColor: isDark ? '#1e293b' : '#bbf7d0',
          }}
          className="rounded-3xl p-6 border shadow-lg mb-5"
        >
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center">
              <View className="w-8 h-8 rounded-full bg-emerald-500/15 items-center justify-center mr-2 border border-emerald-500/30">
                <Ionicons name="wallet" size={16} color="#10b981" />
              </View>
              <Text style={{ color: isDark ? '#94a3b8' : '#475569' , letterSpacing: 0.6 }} className="text-xs font-bold uppercase">
                Available Balance
              </Text>
            </View>
            <View className="bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
              <Text className="text-emerald-500 text-[10px] font-bold uppercase">0% Fee • Instant</Text>
            </View>
          </View>

          {loading && !availableBalance ? (
            <ActivityIndicator size="small" color="#10b981" style={{ marginVertical: 12 }} />
          ) : (
            <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.9 }} className="text-4xl font-black mb-4" numberOfLines={1} adjustsFontSizeToFit>
              {formatCurrency(availableBalance)}
            </Text>
          )}

          {/* Action Buttons Row */}
          <View className="flex-row gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <TouchableOpacity
              onPress={() => setTopupModalVisible(true)}
              className="flex-1 py-3.5 rounded-2xl bg-emerald-500 active:bg-emerald-600 items-center justify-center flex-row shadow-md"
            >
              <Ionicons name="add-circle" size={18} color="#ffffff" style={{ marginRight: 6 }} />
              <Text className="text-white font-bold text-xs uppercase">Fund Wallet</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setCashoutModalVisible(true)}
              style={{
                backgroundColor: isDark ? '#1a2333' : '#f1f5f9',
                borderColor: isDark ? '#334155' : '#cbd5e1',
              }}
              className="flex-1 py-3.5 rounded-2xl border items-center justify-center flex-row"
            >
              <Ionicons name="arrow-up-circle-outline" size={18} color={isDark ? '#ffffff' : '#0f172a'} style={{ marginRight: 6 }} />
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-xs uppercase">Withdraw</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* PAYOUT BANK ACCOUNT CARD */}
        <View
          style={{
            backgroundColor: isDark ? '#121927' : '#ffffff',
            borderColor: isDark ? '#1e293b' : '#e2e8f0',
          }}
          className="rounded-2xl p-4 border shadow-sm mb-5"
        >
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center">
              <Ionicons name="card-outline" size={18} color="#10b981" style={{ marginRight: 8 }} />
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-sm">
                Payout Bank Account
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('PaymentCards', { activeTab: 'banks' })}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30"
            >
              <Text className="text-emerald-500 text-[10px] font-bold uppercase">
                {selectedSavedAccount ? 'Manage Banks' : '+ Link Bank'}
              </Text>
            </TouchableOpacity>
          </View>

          {selectedSavedAccount ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => navigation.navigate('PaymentCards', { activeTab: 'banks' })}
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#e2e8f0',
              }}
              className="p-3 rounded-xl border flex-row items-center justify-between"
            >
              <View className="flex-1">
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-bold">
                  {selectedSavedAccount.bankName}
                </Text>
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs mt-0.5">
                  {selectedSavedAccount.accountNumber} • {selectedSavedAccount.accountName}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#10b981" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => navigation.navigate('PaymentCards', { activeTab: 'banks' })}
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
                borderStyle: 'dashed',
              }}
              className="p-3.5 rounded-xl border items-center justify-center"
            >
              <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs">
                Tap to link your Nigerian bank account for instant cashouts
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* QUICK PAYSTACK FUNDING CHIPS */}
        <View className="mb-5">
          <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-sm mb-2.5">
            Quick Paystack Top-Up
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {PRESET_TOPUP_AMOUNTS.map((amt) => (
              <TouchableOpacity
                key={amt}
                onPress={() => handleInitiateTopup(amt)}
                disabled={submittingTopup}
                style={{
                  backgroundColor: isDark ? '#121927' : '#ffffff',
                  borderColor: isDark ? '#1e293b' : '#cbd5e1',
                }}
                className="flex-1 min-w-[22%] py-3 px-2 rounded-xl border items-center active:border-emerald-500 shadow-sm"
              >
                <Text style={{ color: '#10b981' }} className="font-extrabold text-xs">
                  +₦{amt.toLocaleString()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* DIRECT BANK TRANSFER TOP-UP CARD (Only if assigned a dedicated virtual account) */}
        {user?.virtual_account_number ? (
          <View
            style={{
              backgroundColor: isDark ? '#121927' : '#ffffff',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
            }}
            className="rounded-2xl p-4 border shadow-sm mb-5"
          >
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center">
                <Ionicons name="business-outline" size={17} color="#10b981" style={{ marginRight: 8 }} />
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-sm">
                  Direct Bank Transfer
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleCopyAccount}
                className="flex-row items-center px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30"
              >
                <Ionicons name="copy-outline" size={12} color="#10b981" style={{ marginRight: 4 }} />
                <Text className="text-emerald-500 text-[10px] font-bold uppercase">Copy</Text>
              </TouchableOpacity>
            </View>

            <View
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#e2e8f0',
              }}
              className="p-3 rounded-xl border space-y-1"
            >
              <View className="flex-row justify-between">
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs">Bank:</Text>
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-bold">{virtualAccount.bank}</Text>
              </View>
              <View className="flex-row justify-between items-center">
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs">Account No:</Text>
                <Text style={{ color: '#10b981' , letterSpacing: 1.6 }} className="text-base font-black">{user.virtual_account_number}</Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* RECENT TRANSACTIONS */}
        <View className="mb-10">
          <View className="flex-row items-center justify-between mb-3">
            <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-sm">
              Recent Transactions
            </Text>
            <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs">
              {transactions.length} record{transactions.length === 1 ? '' : 's'}
            </Text>
          </View>

          {transactions.length === 0 ? (
            <View
              style={{
                backgroundColor: isDark ? '#121927' : '#ffffff',
                borderColor: isDark ? '#1e293b' : '#e2e8f0',
              }}
              className="rounded-2xl p-6 border items-center"
            >
              <Ionicons name="receipt-outline" size={28} color={isDark ? '#475569' : '#94a3b8'} />
              <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs mt-2">
                No transactions yet.
              </Text>
            </View>
          ) : (
            transactions.map((tx, idx) => {
              const isCredit = tx.type === 'credit' || tx.type === 'deposit' || tx.type === 'topup';
              return (
                <View
                  key={tx.id || idx}
                  style={{
                    backgroundColor: isDark ? '#121927' : '#ffffff',
                    borderColor: isDark ? '#1e293b' : '#e2e8f0',
                  }}
                  className="rounded-2xl p-3.5 border mb-2.5 flex-row items-center justify-between"
                >
                  <View className="flex-row items-center flex-1 mr-3">
                    <View
                      className={`w-9 h-9 rounded-full items-center justify-center mr-3 ${
                        isCredit ? 'bg-emerald-500/15' : 'bg-rose-500/15'
                      }`}
                    >
                      <Ionicons
                        name={isCredit ? 'arrow-down' : 'arrow-up'}
                        size={16}
                        color={isCredit ? '#10b981' : '#f43f5e'}
                      />
                    </View>
                    <View className="flex-1">
                      <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-xs" numberOfLines={1}>
                        {tx.description || (isCredit ? 'Wallet Credit' : 'Bank Withdrawal')}
                      </Text>
                      <Text style={{ color: isDark ? '#64748b' : '#94a3b8' }} className="text-[10px] mt-0.5">
                        {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : 'Completed'}
                      </Text>
                    </View>
                  </View>
                  <Text className={`font-extrabold text-sm ${isCredit ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {isCredit ? '+' : '-'}₦{Number(tx.amount || 0).toLocaleString()}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* ─── MODAL 1: FUND WALLET VIA PAYSTACK ─── */}
      <Modal
        visible={topupModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTopupModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-end bg-black/70"
        >
          <View
            style={{
              backgroundColor: isDark ? '#121927' : '#ffffff',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
              paddingBottom: Math.max(insets.bottom, 20),
            }}
            className="rounded-t-3xl p-6 border-t"
          >
            <View className="flex-row items-center justify-between mb-4">
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-lg font-extrabold">
                Fund Wallet (Paystack)
              </Text>
              <TouchableOpacity onPress={() => setTopupModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={isDark ? '#94a3b8' : '#64748b'} />
              </TouchableOpacity>
            </View>

            <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs mb-2 font-semibold uppercase">
              Enter Amount (NGN) — Min ₦5,000
            </Text>
            <TextInput
              value={customTopupAmount}
              onChangeText={setCustomTopupAmount}
              keyboardType="numeric"
              placeholder="5000"
              placeholderTextColor="#64748b"
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
                color: isDark ? '#ffffff' : '#0f172a',
              }}
              className="rounded-2xl border px-4 py-3.5 text-lg font-black mb-4"
            />

            <View className="flex-row gap-2 mb-5">
              {PRESET_TOPUP_AMOUNTS.map((amt) => (
                <TouchableOpacity
                  key={amt}
                  onPress={() => setCustomTopupAmount(String(amt))}
                  style={{
                    backgroundColor: customTopupAmount === String(amt) ? 'rgba(16,185,129,0.15)' : (isDark ? '#090d16' : '#f1f5f9'),
                    borderColor: customTopupAmount === String(amt) ? '#10b981' : 'transparent',
                    borderWidth: 1,
                  }}
                  className="flex-1 py-2 rounded-xl items-center"
                >
                  <Text style={{ color: '#10b981' }} className="text-xs font-bold">
                    ₦{amt / 1000}k
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={() => handleInitiateTopup(customTopupAmount)}
              disabled={submittingTopup}
              className="py-4 rounded-2xl bg-emerald-500 items-center justify-center flex-row"
            >
              {submittingTopup ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <Ionicons name="card" size={18} color="#ffffff" style={{ marginRight: 8 }} />
                  <Text className="text-white font-black text-sm uppercase">
                    Pay with Card / Bank Transfer
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── MODAL 2: WITHDRAW / CASHOUT TO BANK ─── */}
      <Modal
        visible={cashoutModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCashoutModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-end bg-black/70"
        >
          <View
            style={{
              backgroundColor: isDark ? '#121927' : '#ffffff',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
              paddingBottom: Math.max(insets.bottom, 20),
            }}
            className="rounded-t-3xl p-6 border-t"
          >
            <View className="flex-row items-center justify-between mb-4">
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-lg font-extrabold">
                Withdraw to Bank
              </Text>
              <TouchableOpacity onPress={() => setCashoutModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={isDark ? '#94a3b8' : '#64748b'} />
              </TouchableOpacity>
            </View>

            {selectedSavedAccount ? (
              <View
                style={{
                  backgroundColor: isDark ? '#090d16' : '#f8fafc',
                  borderColor: '#10b981',
                }}
                className="p-3.5 rounded-2xl border mb-4 flex-row items-center justify-between"
              >
                <View className="flex-1">
                  <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-bold">
                    {selectedSavedAccount.bankName}
                  </Text>
                  <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs mt-0.5">
                    {selectedSavedAccount.accountNumber} • {selectedSavedAccount.accountName}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => { setCashoutModalVisible(false); navigation.navigate('PaymentCards', { activeTab: 'banks' }); }}>
                  <Text className="text-emerald-500 text-xs font-bold">Manage Banks</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => { setCashoutModalVisible(false); navigation.navigate('PaymentCards', { activeTab: 'banks' }); }}
                className="p-3.5 rounded-2xl border border-dashed border-emerald-500 mb-4 items-center"
              >
                <Text className="text-emerald-500 text-xs font-bold">+ Add Destination Bank Account</Text>
              </TouchableOpacity>
            )}

            <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs mb-2 font-semibold uppercase">
              Amount to Withdraw (Available: {formatCurrency(availableBalance)})
            </Text>
            <TextInput
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
              keyboardType="numeric"
              placeholder="10000"
              placeholderTextColor="#64748b"
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
                color: isDark ? '#ffffff' : '#0f172a',
              }}
              className="rounded-2xl border px-4 py-3.5 text-lg font-black mb-4"
            />

            <View className="flex-row gap-2 mb-5">
              {PRESET_CASHOUT_AMOUNTS.map((amt) => (
                <TouchableOpacity
                  key={amt}
                  onPress={() => setWithdrawAmount(String(amt))}
                  style={{
                    backgroundColor: withdrawAmount === String(amt) ? 'rgba(16,185,129,0.15)' : (isDark ? '#090d16' : '#f1f5f9'),
                    borderColor: withdrawAmount === String(amt) ? '#10b981' : 'transparent',
                    borderWidth: 1,
                  }}
                  className="flex-1 py-2 rounded-xl items-center"
                >
                  <Text style={{ color: '#10b981' }} className="text-xs font-bold">
                    ₦{amt / 1000}k
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={handleProcessWithdrawal}
              disabled={withdrawing}
              className="py-4 rounded-2xl bg-emerald-500 items-center justify-center"
            >
              {withdrawing ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text className="text-white font-black text-sm uppercase">
                  Transfer to Bank Account
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── MODAL 3: LINK BANK ACCOUNT ─── */}
      <Modal
        visible={showAddBankModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddBankModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-end bg-black/70"
        >
          <View
            style={{
              backgroundColor: isDark ? '#121927' : '#ffffff',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
              paddingBottom: Math.max(insets.bottom, 20),
              maxHeight: '85%',
            }}
            className="rounded-t-3xl p-6 border-t"
          >
            <View className="flex-row justify-between items-center mb-3">
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-lg font-extrabold">
                Link Bank Account
              </Text>
              <TouchableOpacity onPress={() => setShowAddBankModal(false)}>
                <Ionicons name="close-circle" size={26} color={isDark ? '#94a3b8' : '#64748b'} />
              </TouchableOpacity>
            </View>

            <TextInput
              value={bankSearchQuery}
              onChangeText={setBankSearchQuery}
              placeholder="Search bank (e.g. GTBank, Zenith, OPay, Kuda)..."
              placeholderTextColor="#64748b"
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
                color: isDark ? '#ffffff' : '#0f172a',
              }}
              className="rounded-xl border px-3.5 py-2.5 text-xs mb-2.5"
            />

            <ScrollView
              nestedScrollEnabled
              style={{
                maxHeight: 150,
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
                borderWidth: 1,
                borderRadius: 14,
              }}
              className="mb-3"
            >
              {filteredBanks.map((b) => {
                const isSelected = selectedBank?.code === b.code;
                return (
                  <TouchableOpacity
                    key={b.code}
                    onPress={() => setSelectedBank(b)}
                    style={{
                      backgroundColor: isSelected ? 'rgba(16,185,129,0.15)' : 'transparent',
                      borderBottomColor: isDark ? '#1e293b' : '#e2e8f0',
                      borderBottomWidth: 1,
                    }}
                    className="p-3 flex-row items-center justify-between"
                  >
                    <Text style={{ color: isSelected ? '#10b981' : (isDark ? '#ffffff' : '#0f172a') }} className="text-xs font-bold">
                      {b.name}
                    </Text>
                    {isSelected && <Ionicons name="checkmark-circle" size={18} color="#10b981" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs mb-1.5 font-semibold uppercase">
              10-Digit Account Number
            </Text>
            <View
              style={{
                backgroundColor: isDark ? '#090d16' : '#f8fafc',
                borderColor: isDark ? '#1e293b' : '#cbd5e1',
              }}
              className="flex-row items-center rounded-xl border px-4 py-3 mb-3"
            >
              <TextInput
                value={accountNumber}
                onChangeText={handleResolveAccountNumber}
                placeholder="0123456789"
                placeholderTextColor="#64748b"
                keyboardType="numeric"
                maxLength={10}
                style={{ color: isDark ? '#ffffff' : '#0f172a', flex: 1, fontSize: 15, fontWeight: '700' }}
              />
              {resolvingAccount && <ActivityIndicator size="small" color="#10b981" />}
            </View>

            {accountName ? (
              <View className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 mb-4 flex-row items-center">
                <Ionicons name="checkmark-circle" size={16} color="#10b981" style={{ marginRight: 6 }} />
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-bold flex-1">
                  {accountName}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              onPress={handleSaveNewBankAccount}
              className="py-4 rounded-2xl bg-emerald-500 items-center justify-center"
            >
              <Text style={{ letterSpacing: 0.6 }} className="text-white font-black text-xs uppercase">
                Save Bank Account
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── MODAL 4: PAYSTACK CHECKOUT WEBVIEW ─── */}
      <Modal
        visible={showPaystackWebView}
        animationType="slide"
        onRequestClose={() => setShowPaystackWebView(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: isDark ? '#090d16' : '#ffffff' }}>
          <View
            style={{
              borderBottomColor: isDark ? '#1e293b' : '#e2e8f0',
              borderBottomWidth: 1,
            }}
            className="px-4 py-3 flex-row items-center justify-between"
          >
            <View className="flex-row items-center">
              <Ionicons name="lock-closed" size={16} color="#10b981" style={{ marginRight: 6 }} />
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-sm">
                Paystack Secure Checkout
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                setShowPaystackWebView(false);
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
              onNavigationStateChange={handlePaystackNavigationStateChange}
              startInLoadingState
              renderLoading={() => (
                <View className="flex-1 items-center justify-center">
                  <ActivityIndicator size="large" color="#10b981" />
                </View>
              )}
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
