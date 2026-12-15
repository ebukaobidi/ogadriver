import React, { useState, useEffect } from 'react';
import { adminApi } from '../../api/admin';
import AdminSidebar from '../../components/AdminSidebar';
import AdminHeader from '../../components/AdminHeader';
import {
  Menu,
  Settings,
  CheckCircle,
  AlertTriangle,
  Award,
  Gift,
  ShieldAlert,
  PhoneCall,
  Smartphone,
  Wind,
  VolumeX,
  Dog,
  UserCheck,
  Building2,
  DollarSign,
  Fuel,
  Compass,
  Zap,
  Activity,
  Layers,
  FileCheck,
  Radio,
  Save,
  RefreshCw
} from 'lucide-react';

export default function MobileSettings() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [message, setMessage] = useState(null);
  const [config, setConfig] = useState({
    force_update: false,
    maintenance_mode: false,
    min_version: '1.0.0',
    latest_version: '1.0.0',
    maintenance_message: '',
    force_update_message: '',

    // Ride Preferences (System-wide switches)
    enable_ac_preference: true,
    enable_quiet_ride_preference: true,
    enable_pet_friendly_preference: true,
    enable_female_driver_preference: true,
    enable_corporate_account_preference: true,

    // Mobile Driver App Features
    instant_cashout_enabled: true,
    fuel_loan_enabled: true,
    driver_copilot_enabled: true,
    weekly_sprints_enabled: true,
    vehicle_inspection_enabled: true,
    road_simulator_enabled: true,
    perk_qr_enabled: true,
    enable_driver_radio: true,

    // Mobile Hirer App Features
    fare_negotiation_enabled: true,
    intermediate_stops_enabled: true,
    beneficiary_booking_enabled: true,
    vip_fleet_hire_enabled: true,
    enable_hire_marketplace: true,
    enable_trip_preferences: true,
    enable_in_app_wallet: false,

    // OgaPoints & Rewards in mobile
    points_earn_per_100: 1,
    trip_completion_bonus_points: 50,
    max_discount_cap_percent: 20,
    min_points_to_redeem: 500,
    max_daily_points_redeem: 5000,

    // Mobile Features & Hotlines
    concierge_hotline: '+234 800 642 3748',
    emergency_sos_hotline: '112 / +234 800 767 9111',
    gift_funds_enabled: true,
    max_gift_transfer_daily: 50000,
  });

  const [logs, setLogs] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const configRes = await adminApi.get('/mobile/config');
      if (configRes.data?.data) {
        setConfig((prev) => ({ ...prev, ...configRes.data.data }));
      }

      const tokensRes = await adminApi.get('/mobile/tokens');
      if (tokensRes.data?.data) {
        setTokens(tokensRes.data.data.data || []);
      }

      const logsRes = await adminApi.get('/mobile/logs');
      if (logsRes.data?.data) {
        setLogs(logsRes.data.data.data || []);
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to load mobile settings' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateConfig = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await adminApi.put('/mobile/config', config);
      setMessage({ type: 'success', text: 'Mobile App functions and features aligned and updated live!' });
      setTimeout(() => setMessage(null), 4000);
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to update configuration' });
    } finally {
      setSaving(false);
    }
  };

  const toggle = (key) => {
    setConfig((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="min-h-screen bg-[#0a0f1a] flex font-sans text-slate-300">
      <AdminSidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <AdminHeader onMenuClick={() => setSidebarOpen(true)} />

        <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-y-auto custom-scrollbar space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase tracking-widest">
                  Mobile & PWA Engine
                </span>
                <span className="text-xs text-slate-500">• Unified App Matrix</span>
              </div>
              <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
                <Smartphone className="w-7 h-7 text-emerald-400" />
                Mobile App & PWA Controls
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Configure mobile app features, ride preference toggles, driver micro-services, and platform hotlines in real-time.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={fetchData}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold hover:bg-slate-700 transition border border-white/10"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Reload
              </button>
            </div>
          </div>

          {message && (
            <div
              className={`p-4 rounded-xl flex items-center gap-3 border ${
                message.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {message.type === 'success' ? <CheckCircle className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
              <span className="text-xs font-bold">{message.text}</span>
            </div>
          )}

          <form onSubmit={handleUpdateConfig} className="space-y-6">
            {/* 1. RIDE PREFERENCES TOGGLES */}
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 md:p-6 shadow-xl">
              <div className="flex items-center gap-2.5 mb-2">
                <Wind className="w-5 h-5 text-sky-400" />
                <h2 className="text-base font-black text-white">Ride Preferences (Passenger App & PWA)</h2>
              </div>
              <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                Enable or disable specific ride booking preferences offered to riders during dispatch.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {/* AC */}
                <div
                  onClick={() => toggle('enable_ac_preference')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none flex items-start gap-3 ${
                    config.enable_ac_preference
                      ? 'bg-sky-500/10 border-sky-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <Wind className="w-5 h-5 text-sky-400 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">Air Conditioning</span>
                      <span className="text-[10px] font-bold uppercase">{config.enable_ac_preference ? 'Active' : 'Off'}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">Driver keeps AC on during trip</p>
                  </div>
                </div>

                {/* Quiet Ride */}
                <div
                  onClick={() => toggle('enable_quiet_ride_preference')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none flex items-start gap-3 ${
                    config.enable_quiet_ride_preference
                      ? 'bg-purple-500/10 border-purple-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <VolumeX className="w-5 h-5 text-purple-400 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">Quiet Ride</span>
                      <span className="text-[10px] font-bold uppercase">{config.enable_quiet_ride_preference ? 'Active' : 'Off'}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">Driver maintains silent cabin</p>
                  </div>
                </div>

                {/* Pet Friendly */}
                <div
                  onClick={() => toggle('enable_pet_friendly_preference')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none flex items-start gap-3 ${
                    config.enable_pet_friendly_preference
                      ? 'bg-amber-500/10 border-amber-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <Dog className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">Pet Friendly</span>
                      <span className="text-[10px] font-bold uppercase">{config.enable_pet_friendly_preference ? 'Active' : 'Off'}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">Permits small pets in vehicle</p>
                  </div>
                </div>

                {/* Female Driver Only */}
                <div
                  onClick={() => toggle('enable_female_driver_preference')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none flex items-start gap-3 ${
                    config.enable_female_driver_preference
                      ? 'bg-pink-500/10 border-pink-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <UserCheck className="w-5 h-5 text-pink-400 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">Female Driver Only</span>
                      <span className="text-[10px] font-bold uppercase">{config.enable_female_driver_preference ? 'Active' : 'Off'}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">Prioritize verified female drivers</p>
                  </div>
                </div>

                {/* Corporate Account */}
                <div
                  onClick={() => toggle('enable_corporate_account_preference')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none flex items-start gap-3 ${
                    config.enable_corporate_account_preference
                      ? 'bg-blue-500/10 border-blue-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <Building2 className="w-5 h-5 text-blue-400 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">Corporate Account</span>
                      <span className="text-[10px] font-bold uppercase">{config.enable_corporate_account_preference ? 'Active' : 'Off'}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">Direct company invoicing for rides</p>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. DRIVER MICRO-FEATURES */}
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 md:p-6 shadow-xl">
              <div className="flex items-center gap-2.5 mb-2">
                <Zap className="w-5 h-5 text-emerald-400" />
                <h2 className="text-base font-black text-white">Driver Partner App Capabilities</h2>
              </div>
              <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                Control financial, training, and operational micro-services available to drivers on mobile.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* Instant Cashout */}
                <div
                  onClick={() => toggle('instant_cashout_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.instant_cashout_enabled
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <DollarSign className="w-5 h-5 text-emerald-400 mb-2" />
                  <div className="font-bold text-xs">Instant Cashout</div>
                  <p className="text-[10px] text-slate-400 mt-1">Direct daily settlement to driver bank</p>
                </div>

                {/* Instant Fuel Loan */}
                <div
                  onClick={() => toggle('fuel_loan_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.fuel_loan_enabled
                      ? 'bg-amber-500/10 border-amber-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <Fuel className="w-5 h-5 text-amber-400 mb-2" />
                  <div className="font-bold text-xs">Instant Fuel Financing</div>
                  <p className="text-[10px] text-slate-400 mt-1">Micro-advances for verified drivers</p>
                </div>

                {/* Oga Copilot */}
                <div
                  onClick={() => toggle('driver_copilot_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.driver_copilot_enabled
                      ? 'bg-purple-500/10 border-purple-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <Compass className="w-5 h-5 text-purple-400 mb-2" />
                  <div className="font-bold text-xs">Oga Copilot (AI)</div>
                  <p className="text-[10px] text-slate-400 mt-1">Smart earnings and route optimization</p>
                </div>

                {/* Vehicle 360 Inspection */}
                <div
                  onClick={() => toggle('vehicle_inspection_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.vehicle_inspection_enabled
                      ? 'bg-teal-500/10 border-teal-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <FileCheck className="w-5 h-5 text-teal-400 mb-2" />
                  <div className="font-bold text-xs">Vehicle 360 Inspection</div>
                  <p className="text-[10px] text-slate-400 mt-1">Photo upload & roadworthiness check</p>
                </div>

                {/* OgaDriver Live Radio */}
                <div
                  onClick={() => toggle('enable_driver_radio')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.enable_driver_radio
                      ? 'bg-amber-500/10 border-amber-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <Radio className="w-5 h-5 text-amber-400 mb-2" />
                  <div className="font-bold text-xs flex items-center justify-between">
                    <span>OgaDriver Radio</span>
                    <span className="text-[10px] font-bold uppercase">{config.enable_driver_radio ? 'Active' : 'Off'}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Live streaming radio audio player in mobile app</p>
                </div>
              </div>
            </div>

            {/* 3. HIRER & PASSENGER CAPABILITIES */}
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 md:p-6 shadow-xl">
              <div className="flex items-center gap-2.5 mb-2">
                <Layers className="w-5 h-5 text-blue-400" />
                <h2 className="text-base font-black text-white">Passenger Booking & Dispatch Features</h2>
              </div>
              <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                Configure ride bidding, multi-stop routing, and corporate fleet bookings on mobile & PWA.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* Fare Negotiation */}
                <div
                  onClick={() => toggle('fare_negotiation_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.fare_negotiation_enabled
                      ? 'bg-blue-500/10 border-blue-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="font-bold text-xs text-white">Live Fare Negotiation</div>
                  <p className="text-[10px] text-slate-400 mt-1">Passenger counter-offers and live driver bids</p>
                </div>

                {/* Intermediate Stops */}
                <div
                  onClick={() => toggle('intermediate_stops_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.intermediate_stops_enabled
                      ? 'bg-blue-500/10 border-blue-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="font-bold text-xs text-white">Intermediate Stops</div>
                  <p className="text-[10px] text-slate-400 mt-1">Stop & Continue multi-destination rides</p>
                </div>

                {/* Book For Other */}
                <div
                  onClick={() => toggle('beneficiary_booking_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.beneficiary_booking_enabled
                      ? 'bg-blue-500/10 border-blue-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="font-bold text-xs text-white">Beneficiary Booking</div>
                  <p className="text-[10px] text-slate-400 mt-1">Hailing rides on behalf of family or guest</p>
                </div>

                {/* VIP Fleet Hire */}
                <div
                  onClick={() => toggle('vip_fleet_hire_enabled')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.vip_fleet_hire_enabled
                      ? 'bg-blue-500/10 border-blue-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="font-bold text-xs text-white">VIP Fleet & Escort Hire</div>
                  <p className="text-[10px] text-slate-400 mt-1">Armoured SUVs and executive convoys</p>
                </div>

                {/* Driver Marketplace (Hire Screen Market Button) */}
                <div
                  onClick={() => toggle('enable_hire_marketplace')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.enable_hire_marketplace
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="font-bold text-xs text-white flex items-center justify-between">
                    <span>Hire Screen Market Button</span>
                    <span className="text-[10px] font-bold uppercase">{config.enable_hire_marketplace ? 'Active' : 'Off'}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Show/Hide the Marketplace button on Ride/Hire screen</p>
                </div>

                {/* Trip & Driver Preferences Screen */}
                <div
                  onClick={() => toggle('enable_trip_preferences')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.enable_trip_preferences
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="font-bold text-xs text-white flex items-center justify-between">
                    <span>Trip Preferences Screen</span>
                    <span className="text-[10px] font-bold uppercase">{config.enable_trip_preferences ? 'Active' : 'Off'}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Enable executive trip & chauffeur standard customization</p>
                </div>

                {/* In-App Wallet Payment Switch */}
                <div
                  onClick={() => toggle('enable_in_app_wallet')}
                  className={`p-4 rounded-xl border cursor-pointer transition select-none ${
                    config.enable_in_app_wallet
                      ? 'bg-amber-500/10 border-amber-500/30 text-white'
                      : 'bg-slate-950/40 border-white/5 text-slate-500 opacity-60'
                  }`}
                >
                  <div className="font-bold text-xs text-white flex items-center justify-between">
                    <span>In-App Wallet Payment</span>
                    <span className="text-[10px] font-bold uppercase">{config.enable_in_app_wallet ? 'Enabled' : 'Disabled (Card/Cash Primary)'}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Allow hirers to pay from wallet balance vs instant card/cash</p>
                </div>
              </div>
            </div>

            {/* 4. EMERGENCY & HOTLINES */}
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 md:p-6 shadow-xl">
              <div className="flex items-center gap-2.5 mb-2">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
                <h2 className="text-base font-black text-white">Hotlines & Emergency Telemetry</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1 uppercase tracking-wider">
                    Concierge Hotline
                  </label>
                  <input
                    type="text"
                    value={config.concierge_hotline || '+234 800 642 3748'}
                    onChange={(e) => setConfig({ ...config, concierge_hotline: e.target.value })}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-rose-400 mb-1 uppercase tracking-wider">
                    Emergency SOS Panic Hotline
                  </label>
                  <input
                    type="text"
                    value={config.emergency_sos_hotline || '112 / +234 800 767 9111'}
                    onChange={(e) => setConfig({ ...config, emergency_sos_hotline: e.target.value })}
                    className="w-full bg-slate-950 border border-rose-500/30 rounded-xl px-3.5 py-2.5 text-xs text-rose-400 font-mono font-bold focus:border-rose-400 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1 uppercase tracking-wider">
                    Daily Gift Funds Transfer Cap (₦)
                  </label>
                  <input
                    type="number"
                    value={config.max_gift_transfer_daily || 50000}
                    onChange={(e) => setConfig({ ...config, max_gift_transfer_daily: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Save Button Bar */}
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider transition shadow-lg shadow-emerald-500/20 flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving System Changes...' : 'Save & Publish Live to Mobile & PWA'}
              </button>
            </div>
          </form>

          {/* FCM Devices & Activity Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4">
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 shadow-xl">
              <h3 className="text-sm font-black text-white mb-3 flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400" />
                Registered Mobile Devices ({tokens.length})
              </h3>
              <div className="overflow-x-auto max-h-60 overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] text-slate-500 uppercase font-bold border-b border-white/5">
                    <tr>
                      <th className="py-2">User</th>
                      <th className="py-2">Role</th>
                      <th className="py-2">Token</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {tokens.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2 text-white font-medium">{t.name}</td>
                        <td className="py-2 text-slate-400">{t.role}</td>
                        <td className="py-2 text-slate-500 font-mono text-[10px] truncate max-w-[120px]">{t.fcm_token}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 shadow-xl">
              <h3 className="text-sm font-black text-white mb-3 flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-400" />
                Mobile Security Audit Events
              </h3>
              <div className="overflow-x-auto max-h-60 overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] text-slate-500 uppercase font-bold border-b border-white/5">
                    <tr>
                      <th className="py-2">Timestamp</th>
                      <th className="py-2">Event</th>
                      <th className="py-2">User</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 text-slate-500 whitespace-nowrap">{new Date(l.created_at).toLocaleTimeString()}</td>
                        <td className="py-2 text-emerald-400 font-bold">{l.event}</td>
                        <td className="py-2 text-slate-300">{l.causer?.name || 'Mobile Client'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
