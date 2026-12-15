import React, { useEffect, useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  ChevronRight,
  FolderOpen,
  HelpCircle,
  Lock,
  Menu,
  Share2,
  User,
  Briefcase,
  X,
  Sparkles,
  Zap,
  Gift,
  Copy,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { NotificationBell } from '../NotificationSystem';
import { MessagingButton } from '../MessagingSystem';
import { driverService } from '../../api/drivers';
import InstantCashoutModal from './InstantCashoutModal';
import EditBasicInfoModal from './EditBasicInfoModal';

const StatDial = ({ label, value, percent, color = '#1cd188' }) => {
  const dashArray = 2 * Math.PI * 18;
  const safePercent = Math.min(100, Math.max(0, Number(percent) || 0));
  const dashOffset = dashArray - (dashArray * safePercent) / 100;

  return (
    <div className="flex min-w-0 flex-col items-center">
      <div className="relative mb-2 h-14 w-14">
        <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
          <circle cx="20" cy="20" r="18" fill="none" stroke="#1e293b" strokeWidth="3" />
          <circle
            cx="20"
            cy="20"
            r="18"
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeDasharray={dashArray}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            className="transition-all duration-1000"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-center text-[10px] font-bold text-white">{value}</span>
        </div>
      </div>
      <span className="flex h-6 items-center justify-center text-center text-[9px] uppercase leading-tight tracking-wider text-slate-400">
        {label}
      </span>
    </div>
  );
};

const DriverProfileTab = ({
  user,
  driver,
  setDriver,
  setActiveTab,
  handleLogout,
  languages,
  employmentTypes,
  skills,
  handleAddSkill,
  handleRemoveSkill,
  handleSaveProfile,
  nickname, setNickname, email, setEmail, phone, setPhone, gender, setGender, dateOfBirth, setDateOfBirth, residenceStateId, setResidenceStateId, dbStates, residenceCityId, setResidenceCityId, dbCitiesResidence
}) => {
  const navigate = useNavigate();
  const [earningsSummary, setEarningsSummary] = useState(null);
  const [earningsError, setEarningsError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showVehicleMissingModal, setShowVehicleMissingModal] = useState(false);
  const [showInstantCashout, setShowInstantCashout] = useState(false);
  const [newSkill, setNewSkill] = useState('');
  const [showFuelLoanModal, setShowFuelLoanModal] = useState(false);
  const [loanAccountNumber, setLoanAccountNumber] = useState('');
  const [showInterStateModal, setShowInterStateModal] = useState(false);
  const [showDestinationModal, setShowDestinationModal] = useState(false);
  const [interStateData, setInterStateData] = useState({ state: '', city: '' });
  const [destinations, setDestinations] = useState([]);
  const [newDestination, setNewDestination] = useState({ title: '', address: '' });
  const [biometricEnabled, setBiometricEnabled] = useState(driver?.biometric_enabled || false);
  const [twoFaEnabled, setTwoFaEnabled] = useState(driver?.two_fa_enabled || false);
  const [interStateEnabled, setInterStateEnabled] = useState(driver?.inter_state_enabled || false);
  const [bankName, setBankName] = useState(driver?.bank_name || '');
  const [accountNumber, setAccountNumber] = useState(driver?.account_number || '');
  const [emergencyName, setEmergencyName] = useState(driver?.emergency_contact_name || '');
  const [emergencyPhone, setEmergencyPhone] = useState(driver?.emergency_contact_phone || '');
  const [weeklyGoal, setWeeklyGoal] = useState(driver?.weekly_goal || 50000);
  const [showBankModal, setShowBankModal] = useState(false);
  const [isVerifyingBank, setIsVerifyingBank] = useState(false);
  const [bankVerified, setBankVerified] = useState(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [showBasicInfoModal, setShowBasicInfoModal] = useState(false);


  useEffect(() => {
    let isCurrent = true;

    const loadEarnings = async () => {
      if (!driver?.id) {
        setEarningsSummary(null);
        setEarningsError('Your driver profile is not available.');
        return;
      }

      setEarningsSummary(null);
      setEarningsError('');
      try {
        const response = await driverService.getEarningsSummary(driver.id);
        const summary = response?.data;
        const hasValidAmounts = summary
          && ['today_earnings', 'month_earnings', 'total_earnings']
            .every((field) => summary[field] !== null
              && summary[field] !== undefined
              && Number.isFinite(Number(summary[field])));
        if (!isCurrent) return;
        if (!hasValidAmounts) {
          if (isCurrent) setEarningsError('Earnings data is unavailable.');
          return;
        }
        setEarningsSummary(summary);
      } catch (error) {
        if (isCurrent) {
          setEarningsSummary(null);
          setEarningsError(error.response?.data?.message || 'Could not load earnings from the server.');
        }
      }
    };

    loadEarnings();
    return () => {
      isCurrent = false;
    };
  }, [driver?.id]);

  const profileUser = driver?.user || user;
  const verificationProgress = useMemo(() => {
    if (!driver) return null;
    const completedChecks = [
      Boolean(driver.license_number),
      Boolean(driver.nin),
      Boolean(driver.vehicle_make || driver.vehicle?.make),
      Boolean(profileUser?.avatar || profileUser?.avatar_url),
      Boolean(driver.guarantor_a_name),
    ].filter(Boolean).length;
    return Math.round((completedChecks / 5) * 100);
  }, [driver, profileUser]);

  const updateDriver = async (values) => {
    if (!driver?.id || !setDriver) {
      setActionError('Your driver profile is unavailable. Sign in again and retry.');
      return null;
    }

    setSaving(true);
    setActionError('');
    try {
      const response = await driverService.updateProfile(driver.id, values);
      const updatedDriver = response?.data;
      if (!updatedDriver?.id) {
        throw new Error('The server did not return the updated driver profile.');
      }
      setDriver((current) => ({ ...current, ...updatedDriver }));
      return updatedDriver;
    } catch (error) {
      setActionError(error.response?.data?.message || error.message || 'Could not save your profile.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleServiceModeChange = async (mode) => {
    if (driver?.service_mode === mode) return;

    const updatedDriver = await updateDriver({ service_mode: mode });
    if (!updatedDriver) return;

    if ((mode === 'driver_with_vehicle' || mode === 'both') && !(driver?.vehicle_make || driver?.vehicle_model || driver?.license_plate || driver?.vehicle)) {
      setShowVehicleMissingModal(true);
    }
    
    if ((mode === 'driver_without_vehicle' || mode === 'both') && !(driver?.guarantor_a_name || driver?.guarantor_b_name)) {
      alert("Please ensure you update your Guarantors and Police Clearance in the Documents section to be fully active as a Driver Partner.");
    }
  };

  const toggleOnline = async () => {
    if (!driver?.id || !setDriver) {
      setActionError('Your driver profile is unavailable. Sign in again and retry.');
      return;
    }

    setSaving(true);
    setActionError('');
    try {
      const response = await driverService.toggleOnline(driver.id);
      const isOnline = response?.data?.is_online;
      if (typeof isOnline !== 'boolean') {
        throw new Error('The server did not return your saved online status.');
      }
      setDriver((current) => ({ ...current, is_online: isOnline }));
    } catch (error) {
      setActionError(error.response?.data?.message || error.message || 'Could not update your online status.');
    } finally {
      setSaving(false);
    }
  };

  const handlePreferenceToggle = (field, value) => updateDriver({ [field]: value });

  const shareReferralLink = async () => {
    const referralCode = user?.referral_code || user?.system_id;
    if (!referralCode) {
      setActionError('A referral code is not available on your account yet.');
      return;
    }

    const referralUrl = `${window.location.origin}/r/${encodeURIComponent(referralCode)}`;
    try {
      if (navigator.share) {
        await navigator.share({ url: referralUrl });
      } else {
        await navigator.clipboard.writeText(referralUrl);
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setActionError('Could not share the referral link.');
      }
    }
  };

  const doLogout = () => {
    if (handleLogout) {
      handleLogout();
      return;
    }
    navigate('/login');
  };

  const isOnline = driver?.is_online === true;
  const displayId = driver?.formatted_id || profileUser?.system_id || '—';
  const fullName = [profileUser?.first_name, profileUser?.last_name].filter(Boolean).join(' ');
  const avatar = profileUser?.avatar || profileUser?.avatar_url;
  const referralCode = profileUser?.referral_code || profileUser?.system_id;
  const currencySymbol = profileUser?.currency_symbol || driver?.currency_symbol || '₦';
  const boostPrice = currencySymbol === '₦' ? '500' : '0.50';
  
  const driverTier = driver?.total_jobs > 500 ? 'Merit' : driver?.total_jobs > 100 ? 'Gold' : driver?.total_jobs > 20 ? 'Silver' : 'Standard';
  const tierColor = driverTier === 'Merit' ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white' : driverTier === 'Gold' ? 'bg-amber-500 text-amber-950' : driverTier === 'Silver' ? 'bg-slate-300 text-slate-900' : 'bg-slate-700 text-slate-300';

  const systemId = profileUser?.system_id || driver?.system_id || '—';
  const fleetBonus = currencySymbol === '₦' ? '500' : '5.00';
  const independentBonus = currencySymbol === '₦' ? '1,000' : '10.00';

  if (!driver) {
    return (
      <div className="mx-auto max-w-md p-6 text-center text-slate-300" role="alert">
        Driver profile data could not be loaded from the server.
      </div>
    );
  }

  const hasVehicle = Boolean(driver?.has_vehicle || driver?.vehicle_make || driver?.license_plate);
  const vehicleSubtitle = hasVehicle
    ? ([driver?.vehicle_make, driver?.vehicle_model].filter(Boolean).join(' ') || 'Vehicle Verified') + (driver?.license_plate ? ` · ${driver.license_plate}` : '')
    : 'Driver Partner · Seeking Car Placement';

  return (
    <div className="min-h-[100dvh] bg-[#0f172a] pb-28 text-white font-sans">
      {/* Top Header Bar */}
      <div className="px-4 pt-4 flex justify-between items-center mb-3">
        <div>
          <div className="flex items-baseline mb-0.5">
            <span className="text-amber-400 font-black text-xs tracking-wider uppercase">OGADRIVERS</span>
            <span className="text-white font-black text-xs tracking-wider uppercase ml-1">PARTNERS</span>
          </div>
          <h1 className="text-white font-black text-2xl">Profile</h1>
        </div>
        <NotificationBell />
      </div>

      <div className="px-4 space-y-4">
        {/* 1. Header Profile Card */}
        <div className="bg-[#1e293b] border border-slate-800 rounded-3xl p-5 shadow-xl flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-amber-400 flex items-center justify-center text-slate-950 text-xl font-black shrink-0 border-2 border-amber-300 shadow-md overflow-hidden">
            {avatar ? (
              <img src={avatar} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              (fullName || 'TO').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h2 className="text-white font-black text-xl truncate">{fullName || 'Partner Driver'}</h2>
            <p className="text-slate-400 text-xs font-semibold mt-0.5 truncate">{vehicleSubtitle}</p>
            <div className="flex items-center gap-1 mt-1 text-emerald-400 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Verified partner</span>
            </div>
          </div>
        </div>

        {/* 2. Top Quick Actions Menu */}
        <div className="bg-[#1e293b] border border-slate-800 rounded-3xl overflow-hidden shadow-lg">
          <button
            onClick={() => setActiveTab('boost')}
            className="w-full p-4 flex items-center justify-between border-b border-slate-800/80 hover:bg-slate-800/50 transition text-left"
          >
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-amber-400" />
              <span className="text-white font-bold text-sm">Boost my profile</span>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500" />
          </button>

          <button
            onClick={() => setActiveTab('referrals')}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-800/50 transition text-left"
          >
            <div className="flex items-center gap-3">
              <Gift className="w-5 h-5 text-emerald-400" />
              <span className="text-white font-bold text-sm">Referral earnings</span>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {/* 3. Main Menu Group */}
        <div className="bg-[#1e293b] border border-slate-800 rounded-3xl overflow-hidden shadow-lg divide-y divide-slate-800/60">
          <button
            onClick={() => setActiveTab('documents')}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-800/50 transition text-left"
          >
            <span className="text-white font-bold text-sm">Documents & licence</span>
            <ChevronRight className="w-5 h-5 text-slate-500" />
          </button>

          <button
            onClick={() => setActiveTab('vehicle')}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-800/50 transition text-left"
          >
            <span className="text-white font-bold text-sm">Vehicle details</span>
            <ChevronRight className="w-5 h-5 text-slate-500" />
          </button>

          <button
            onClick={() => setActiveTab('schedule')}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-800/50 transition text-left"
          >
            <span className="text-white font-bold text-sm">Hire availability</span>
            <ChevronRight className="w-5 h-5 text-slate-500" />
          </button>

          <button
            onClick={() => setShowBankModal(true)}
            className="w-full p-4 flex items-center justify-between hover:bg-slate-800/50 transition text-left"
          >
            <span className="text-white font-bold text-sm">Bank account</span>
            <ChevronRight className="w-5 h-5 text-slate-500" />
          </button>

          <div className="p-4 flex items-center justify-between">
            <span className="text-white font-bold text-sm">Country: Nigeria NG</span>
            <ChevronRight className="w-5 h-5 text-slate-500" />
          </div>
        </div>

        {/* 4. Partner Support Button */}
        <button
          onClick={() => window.location.href = 'tel:08000000000'}
          className="w-full bg-[#1e293b] border border-slate-800 rounded-3xl p-4 flex items-center justify-center gap-2 hover:bg-slate-800/80 transition text-white font-bold text-base shadow-lg"
        >
          <HelpCircle className="w-5 h-5 text-white" />
          <span>Partner support</span>
        </button>

        {/* 5. Sign Out Button */}
        <button
          onClick={doLogout}
          className="w-full bg-rose-500/10 border border-rose-500/30 rounded-3xl p-4 text-center text-rose-400 font-bold text-sm hover:bg-rose-500/20 transition"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
};

const PreferenceToggle = ({ label, description, checked, disabled, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-900/30 p-3">
    <span>
      <span className="block text-sm font-bold text-white">{label}</span>
      <span className="block text-[10px] text-slate-500">{description}</span>
    </span>
    <div className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-[#1cd188]' : 'bg-slate-700'} ${disabled ? 'opacity-50' : ''}`}>
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </div>
    <input
      type="checkbox"
      className="sr-only"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
    />
  </label>
);

export default DriverProfileTab;
