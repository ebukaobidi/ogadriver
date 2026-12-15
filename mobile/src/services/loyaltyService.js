import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import api from '../api/api';

const Storage = {
  getItemAsync: async (key) => {
    if (Platform.OS === 'web') return localStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  },
  setItemAsync: async (key, val) => {
    if (Platform.OS === 'web') return localStorage.setItem(key, val);
    return await SecureStore.setItemAsync(key, val);
  },
};

export const loyaltyService = {
  async getConfig() {
    try {
      const res = await api.get('/app-config').catch(() => null);
      if (res?.data?.success && res.data.data) {
        return res.data.data;
      }
    } catch (e) {}
    return {
      points_earn_per_100: 1,
      trip_completion_bonus_points: 50,
      weekly_hire_bonus_points: 200,
      referral_bonus_points: 500,
      max_discount_cap_percent: 20,
      min_points_to_redeem: 500,
      max_daily_points_redeem: 5000,
      points_to_naira_ratio: 1.0,
      concierge_hotline: '+234 805 404 4980',
      emergency_sos_hotline: '112 / +234 805 404 4980',
      gift_funds_enabled: true,
      max_gift_transfer_daily: 50000,
    };
  },

  async getPoints() {
    try {
      const res = await api.get('/loyalty').catch(() => null);
      if (res?.data?.success && typeof res.data.data?.points === 'number') {
        await Storage.setItemAsync('client_loyalty_points', res.data.data.points.toString());
        return res.data.data.points;
      }
      if (typeof res?.data?.points === 'number') {
        await Storage.setItemAsync('client_loyalty_points', res.data.points.toString());
        return res.data.points;
      }
    } catch (e) {}

    const local = await Storage.getItemAsync('client_loyalty_points');
    if (local !== null) {
      return parseInt(local, 10) || 1000;
    }

    return 1000;
  },

  async getHistory() {
    try {
      const res = await api.get('/loyalty').catch(() => null);
      if (res?.data?.success && Array.isArray(res.data.data?.history)) {
        return res.data.data.history;
      }
      if (Array.isArray(res?.data?.history)) {
        return res.data.history;
      }
    } catch (e) {}

    return [];
  },

  async earnPoints(pointsToEarn, description = 'Completed Trip Reward') {
    try {
      const res = await api.post('/loyalty/earn', { points: pointsToEarn, description }).catch(() => null);
      if (res?.data?.points !== undefined) {
        await Storage.setItemAsync('client_loyalty_points', String(res.data.points));
        return res.data.points;
      }
    } catch (e) {}
    const current = await this.getPoints();
    return current;
  },

  async redeemPoints(pointsToRedeem, description = 'Ride Fare Discount') {
    const current = await this.getPoints();
    if (current < pointsToRedeem) {
      throw new Error('Insufficient points balance.');
    }
    const res = await api.post('/loyalty/redeem', { points: pointsToRedeem, description });
    const newTotal = res?.data?.data?.points ?? res?.data?.points ?? Math.max(0, current - pointsToRedeem);
    await Storage.setItemAsync('client_loyalty_points', String(newTotal));
    return newTotal;
  },
};

export default loyaltyService;
