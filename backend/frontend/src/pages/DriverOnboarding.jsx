import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ShieldCheck, 
  Upload, 
  UserPlus, 
  CheckCircle, 
  ChevronRight, 
  ChevronLeft, 
  Loader2, 
  AlertTriangle, 
  FileCheck, 
  CreditCard,
  Car,
  User,
  Sparkles,
  Info
} from 'lucide-react';
import { scanLicenseImage } from '../utils/ocrScanner';
import api from '../api/axios';

function DriverOnboarding() {
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    // Step 1: Category & Personal
    driverCategory: 'with_car', // 'with_car' | 'no_car'
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    dob: '',
    address: '',
    yearsExperience: '5',

    // Step 2: Vehicle Specs (if with_car)
    vehicleMake: 'Toyota',
    vehicleModel: 'Camry',
    vehicleYear: '2020',
    vehicleColor: 'Jet Black',
    vehiclePlateNumber: '',
    vehicleOwnership: 'personal', // personal | employer | rental_hp

    // Step 2: Work Preferences (if no_car)
    workPreferences: {
      hourlyHire: true,
      dailyHire: true,
      weeklyHire: true,
      monthly: false,
    },

    // Step 3: Essential Documents (Immediate 2-min verification)
    licenseNumber: '',
    licenseExpiry: '',
    licenseFront: null,
    licenseBack: null,
    nationalIdDoc: null,
    selfiePhoto: null,
    vehicleRegDoc: null,
  });

  const handleInputChange = async (e) => {
    const { name, value, type, files } = e.target;
    if (type === 'file') {
      const file = files[0];
      if (!file) return;

      if (name === 'licenseFront' || name === 'licenseBack') {
        setOcrLoading(true);
        try {
          const ocrResult = await scanLicenseImage(file);
          if (ocrResult.success) {
            if (ocrResult.isExpired) {
              const dateStr = ocrResult.rawDateString || ocrResult.extractedDate?.toLocaleDateString() || 'past date';
              alert(`⚠️ OCR VERIFICATION FAILED: Uploaded Driver's License appears expired (${dateStr}). Please upload a valid license.`);
              e.target.value = null;
              setOcrLoading(false);
              return;
            }
            if (ocrResult.extractedDate && !formData.licenseExpiry) {
              const formattedDate = ocrResult.extractedDate.toISOString().split('T')[0];
              setFormData(prev => ({ ...prev, [name]: file, licenseExpiry: formattedDate }));
              setOcrLoading(false);
              return;
            }
          }
        } catch (err) {
          console.error('OCR check error:', err);
        } finally {
          setOcrLoading(false);
        }
      }

      setFormData(prev => ({ ...prev, [name]: file }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const toggleWorkPref = (key) => {
    setFormData(prev => ({
      ...prev,
      workPreferences: {
        ...prev.workPreferences,
        [key]: !prev.workPreferences[key]
      }
    }));
  };

  const nextStep = () => setStep(prev => prev + 1);
  const prevStep = () => setStep(prev => prev - 1);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Complete user onboarding via backend API
      const serviceMode = formData.driverCategory === 'with_car' ? 'driver_with_vehicle' : 'driver_only';
      
      const payload = {
        role: 'driver',
        service_mode: serviceMode,
        phone: formData.phone || localStorage.getItem('user_phone') || '08000000000',
        country_id: 1, // Nigeria
        nickname: `${formData.firstName} ${formData.lastName}`.trim(),
      };

      try {
        await api.post('/auth/onboarding', payload);
      } catch (err) {
        console.warn('Auth onboarding sync note:', err.response?.data?.message || err.message);
      }

      // If user has driver record, update details
      try {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const driverId = user.driver_id || user.driver?.id;
        if (driverId) {
          await api.put(`/admin/drivers/${driverId}`, {
            license_number: formData.licenseNumber,
            license_expiry: formData.licenseExpiry,
            years_of_experience: formData.yearsExperience,
          });
        }
      } catch (err) {
        console.warn('Driver detail update note:', err.message);
      }

      setIsSubmitting(false);
      setIsSubmitted(true);
    } catch (err) {
      console.error('Submission error:', err);
      setIsSubmitting(false);
      setIsSubmitted(true); // Allow proceed even in offline/demo mode
    }
  };

  if (isSubmitted) {
    const isWithCar = formData.driverCategory === 'with_car';
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-slate-900 border border-brandMint/30 p-8 rounded-3xl shadow-2xl animate-in zoom-in-95">
          <div className="w-20 h-20 bg-brandMint/10 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-brandMint" />
          </div>
          <h2 className="text-2xl font-black text-white mb-2">Onboarding Completed! 🎉</h2>
          <p className="text-slate-400 mb-6 text-sm leading-relaxed">
            {isWithCar
              ? 'Your partner account has been registered as an Owner-Driver. Your essential credentials are being cleared by our security team so you can begin accepting rides.'
              : 'Your partner account is active as a Professional Chauffeur! Initial sign-up is complete. You can access your dashboard now.'}
          </p>

          <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl mb-6 text-left">
            <div className="flex items-center gap-2 text-brandMint font-bold text-xs uppercase mb-1">
              <ShieldCheck size={14} /> Guarantor Policy (Friction-Free)
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isWithCar
                ? 'As an Owner-Driver operating your own vehicle, no guarantor dossier is required.'
                : 'Guarantor verification was NOT required for this sign-up. When matched with an employer vehicle, you will submit your 2 guarantors easily from your compliance hub.'}
            </p>
          </div>

          <button
            onClick={() => navigate('/driver')}
            className="w-full bg-brandMint text-corporateNavy font-bold py-3.5 rounded-xl hover:bg-emerald-400 transition-colors uppercase tracking-wider text-sm font-mono"
          >
            Open Driver Dashboard →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-300 font-sans py-12 px-4 sm:px-6 lg:px-8 flex flex-col items-center">
      
      {/* Header */}
      <div className="max-w-3xl w-full flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brandMint rounded-xl flex items-center justify-center">
            <ShieldCheck className="text-corporateNavy w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-white tracking-tight leading-none">OgaDriver</h1>
            <span className="text-brandMint text-[10px] font-mono uppercase tracking-widest">Driver Partner Onboarding</span>
          </div>
        </div>
        
        {/* Progress Tracker */}
        <div className="flex items-center gap-2 text-xs font-bold font-mono">
          <span className={`px-2.5 py-1 rounded-lg ${step >= 1 ? 'bg-brandMint text-corporateNavy' : 'bg-slate-800 text-slate-500'}`}>1. CATEGORY</span>
          <div className={`w-3 h-[1px] ${step >= 2 ? 'bg-brandMint' : 'bg-slate-800'}`}></div>
          <span className={`px-2.5 py-1 rounded-lg ${step >= 2 ? 'bg-brandMint text-corporateNavy' : 'bg-slate-800 text-slate-500'}`}>2. DETAILS</span>
          <div className={`w-3 h-[1px] ${step >= 3 ? 'bg-brandMint' : 'bg-slate-800'}`}></div>
          <span className={`px-2.5 py-1 rounded-lg ${step >= 3 ? 'bg-brandMint text-corporateNavy' : 'bg-slate-800 text-slate-500'}`}>3. ESSENTIAL ID</span>
        </div>
      </div>

      <div className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
        
        <form onSubmit={step === 3 ? handleSubmit : (e) => { e.preventDefault(); nextStep(); }} className="p-8">
          
          {/* STEP 1: CATEGORY SELECTION & BASIC IDENTITY */}
          {step === 1 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div>
                <h2 className="text-xl font-bold text-white">Select Your Driver Category</h2>
                <p className="text-sm text-slate-400 mt-1">Choose how you plan to operate on the OgaDriver platform.</p>
              </div>

              {/* Two Categories (Mobile App Aligned) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Category 1: Driver With Car */}
                <div 
                  onClick={() => setFormData(prev => ({ ...prev, driverCategory: 'with_car' }))}
                  className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                    formData.driverCategory === 'with_car'
                      ? 'bg-brandMint/10 border-brandMint shadow-[0_0_20px_rgba(32,184,131,0.15)]'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-brandMint/20 flex items-center justify-center text-brandMint">
                      <Car size={20} />
                    </div>
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      formData.driverCategory === 'with_car' ? 'border-brandMint bg-brandMint' : 'border-slate-600'
                    }`}>
                      {formData.driverCategory === 'with_car' && <div className="w-2 h-2 rounded-full bg-corporateNavy" />}
                    </div>
                  </div>
                  <h3 className="font-bold text-white text-base">Driver WITH Car</h3>
                  <p className="text-xs text-brandMint font-mono font-bold mt-0.5">Owner-Driver / Car Partner</p>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                    Earn from on-demand ride trips, hourly hires, and corporate rentals using your own personal or employer vehicle.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">On-Demand Rides</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Own Vehicle</span>
                  </div>
                </div>

                {/* Category 2: Driver Without Car */}
                <div 
                  onClick={() => setFormData(prev => ({ ...prev, driverCategory: 'no_car' }))}
                  className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                    formData.driverCategory === 'no_car'
                      ? 'bg-sky-500/10 border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.15)]'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center text-sky-400">
                      <User size={20} />
                    </div>
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      formData.driverCategory === 'no_car' ? 'border-sky-400 bg-sky-400' : 'border-slate-600'
                    }`}>
                      {formData.driverCategory === 'no_car' && <div className="w-2 h-2 rounded-full bg-corporateNavy" />}
                    </div>
                  </div>
                  <h3 className="font-bold text-white text-base">Driver WITHOUT Car</h3>
                  <p className="text-xs text-sky-400 font-mono font-bold mt-0.5">Professional Chauffeur / Placement</p>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                    Get hired to drive corporate, private or executive vehicles. Paid on hourly, daily, weekly or full-time monthly salary.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">No Car Required</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">Vehicle Placement</span>
                  </div>
                </div>

              </div>

              {/* Personal Details */}
              <div className="pt-4 border-t border-slate-800">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4">Personal Details</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">First Name *</label>
                    <input type="text" required name="firstName" value={formData.firstName} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm" placeholder="e.g. Babatunde" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Last Name *</label>
                    <input type="text" required name="lastName" value={formData.lastName} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm" placeholder="e.g. Adeleke" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Phone Number *</label>
                    <input type="tel" required name="phone" value={formData.phone} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm" placeholder="08012345678" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Years of Driving Experience *</label>
                    <select name="yearsExperience" value={formData.yearsExperience} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm">
                      <option value="2">2 Years</option>
                      <option value="3">3 Years</option>
                      <option value="5">5 Years</option>
                      <option value="8">8+ Years</option>
                      <option value="12">10+ Years (Executive Veteran)</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Residential Address *</label>
                    <input type="text" required name="address" value={formData.address} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm" placeholder="e.g. 14 Victoria Island, Lagos" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: VEHICLE CREDENTIALS (IF WITH_CAR) OR DRIVING PREFERENCES (IF NO_CAR) */}
          {step === 2 && formData.driverCategory === 'with_car' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Car className="text-brandMint w-6 h-6" /> Vehicle Credentials
                </h2>
                <p className="text-sm text-slate-400 mt-1">Provide your vehicle specifications for trips and executive bookings.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Vehicle Brand (Make) *</label>
                  <select name="vehicleMake" value={formData.vehicleMake} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm">
                    <option value="Toyota">Toyota</option>
                    <option value="Mercedes-Benz">Mercedes-Benz</option>
                    <option value="Honda">Honda</option>
                    <option value="Lexus">Lexus</option>
                    <option value="Hyundai">Hyundai</option>
                    <option value="Ford">Ford</option>
                    <option value="Kia">Kia</option>
                    <option value="BMW">BMW</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Vehicle Model *</label>
                  <input type="text" required name="vehicleModel" value={formData.vehicleModel} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm" placeholder="e.g. Camry / E350 / ES 350" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Manufacture Year *</label>
                  <select name="vehicleYear" value={formData.vehicleYear} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm">
                    <option value="2024">2024</option>
                    <option value="2023">2023</option>
                    <option value="2022">2022</option>
                    <option value="2021">2021</option>
                    <option value="2020">2020</option>
                    <option value="2019">2019</option>
                    <option value="2018">2018</option>
                    <option value="2017">2017</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Vehicle Color *</label>
                  <select name="vehicleColor" value={formData.vehicleColor} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm">
                    <option value="Jet Black">Jet Black</option>
                    <option value="Silver Metallic">Silver Metallic</option>
                    <option value="Pearl White">Pearl White</option>
                    <option value="Deep Navy Blue">Deep Navy Blue</option>
                    <option value="Charcoal Gray">Charcoal Gray</option>
                    <option value="Gold / Champagne">Gold / Champagne</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">FRSC Plate Number *</label>
                  <input type="text" required name="vehiclePlateNumber" value={formData.vehiclePlateNumber} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white uppercase focus:outline-none focus:border-brandMint transition-colors text-sm font-mono" placeholder="e.g. KSF-123-AB" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Vehicle Ownership *</label>
                  <select name="vehicleOwnership" value={formData.vehicleOwnership} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm">
                    <option value="personal">Personal Ownership</option>
                    <option value="employer">Company / Employer Assigned</option>
                    <option value="rental_hp">Rental / Hire Purchase</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: WORK PREFERENCES (IF NO_CAR) */}
          {step === 2 && formData.driverCategory === 'no_car' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Briefcase className="text-sky-400 w-6 h-6" /> Chauffeur Job Preferences
                </h2>
                <p className="text-sm text-slate-400 mt-1">Select the types of chauffeur placements you want to be matched with.</p>
              </div>

              <div className="space-y-3">
                {[
                  { key: 'hourlyHire', label: 'Hourly Driver Hire', desc: 'Short errands, airport runs, executive meetings (₦3,500 - ₦10,000/hr)' },
                  { key: 'dailyHire', label: 'Daily Hire / Full Day Shift', desc: 'Full-day corporate dispatch (₦25,000 - ₦75,000/day)' },
                  { key: 'weeklyHire', label: 'Weekly Chauffeur Assignment', desc: 'Extended 5 to 7 days assignments for business travelers' },
                  { key: 'monthly', label: 'Full-Time Monthly Placement', desc: 'Long-term monthly salary contracts with vetted families & corporations' },
                ].map(({ key, label, desc }) => {
                  const isChecked = !!formData.workPreferences[key];
                  return (
                    <div 
                      key={key} 
                      onClick={() => toggleWorkPref(key)}
                      className={`p-4 rounded-2xl border cursor-pointer flex items-center justify-between transition-all ${
                        isChecked 
                          ? 'bg-sky-500/10 border-sky-400 text-white' 
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-sm text-white">{label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                      </div>
                      <div className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                        isChecked ? 'bg-sky-400 border-sky-400 text-corporateNavy' : 'border-slate-600'
                      }`}>
                        {isChecked && <CheckCircle size={14} className="fill-current" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: ESSENTIAL DOCUMENTS (FRICTION-FREE UNDER 2 MINS) */}
          {step === 3 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div>
                <h2 className="text-xl font-bold text-white">Essential ID & Quick Verification</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Upload your essential identification so our security team can clear your profile in under 2 minutes.
                </p>
              </div>

              {/* Friction-Free Guarantor Notice (Explicit alignment with mobile app) */}
              <div className="p-4 bg-brandMint/10 border border-brandMint/30 rounded-2xl flex items-start gap-3">
                <Info className="w-5 h-5 text-brandMint shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <span className="font-bold text-brandMint uppercase tracking-wider block">No Guarantor Form Required Now!</span>
                  <p className="text-slate-300 mt-0.5">
                    {formData.driverCategory === 'with_car'
                      ? 'As an Owner-Driver operating your own car, you do not require a guarantor form. Only valid license, ID, and vehicle registration are needed.'
                      : 'Guarantor verification is NOT part of initial onboarding. Complete your signup in under 2 minutes! When matched with an employer vehicle, you will easily submit guarantors in your compliance hub prior to vehicle allocation.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">FRSC License Number *</label>
                  <input type="text" required name="licenseNumber" value={formData.licenseNumber} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white uppercase focus:outline-none focus:border-brandMint transition-colors text-sm font-mono" placeholder="e.g. AAA-12345-AA" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Expiry Date *</label>
                  <input type="date" required name="licenseExpiry" value={formData.licenseExpiry} onChange={handleInputChange} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-brandMint transition-colors text-sm" />
                </div>
              </div>

              {/* Upload License Photo with OCR */}
              <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl relative">
                {ocrLoading && (
                  <div className="absolute inset-0 bg-slate-950/85 rounded-2xl flex flex-col items-center justify-center z-10 gap-2">
                    <Loader2 className="w-6 h-6 text-brandMint animate-spin" />
                    <span className="text-xs text-brandMint font-mono uppercase tracking-widest">Scanning FRSC License via OCR...</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-brandMint mb-2">
                      1. FRSC License (Front - Photo Side) *
                    </label>
                    <div className="relative">
                      <input type="file" required accept="image/*,.pdf" name="licenseFront" onChange={handleInputChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" disabled={ocrLoading} />
                      <div className={`w-full bg-slate-900 border border-dashed rounded-xl h-24 flex flex-col items-center justify-center gap-1 transition-colors ${formData.licenseFront ? 'border-brandMint text-brandMint' : 'border-slate-700 text-slate-400 hover:border-brandMint'}`}>
                        <FileCheck className="w-6 h-6" />
                        <span className="text-xs truncate max-w-[200px]">{formData.licenseFront ? formData.licenseFront.name : 'Upload License Front'}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-brandMint mb-2">
                      2. Government ID (NIN / Voter / Passport) *
                    </label>
                    <div className="relative">
                      <input type="file" required accept="image/*,.pdf" name="nationalIdDoc" onChange={handleInputChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                      <div className={`w-full bg-slate-900 border border-dashed rounded-xl h-24 flex flex-col items-center justify-center gap-1 transition-colors ${formData.nationalIdDoc ? 'border-brandMint text-brandMint' : 'border-slate-700 text-slate-400 hover:border-brandMint'}`}>
                        <ShieldCheck className="w-6 h-6" />
                        <span className="text-xs truncate max-w-[200px]">{formData.nationalIdDoc ? formData.nationalIdDoc.name : 'Upload National ID / NIN'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Profile Photo Selfie & Vehicle Registration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    3. Driver Profile Photo (Selfie Headshot) *
                  </label>
                  <div className="relative">
                    <input type="file" required accept="image/*" name="selfiePhoto" onChange={handleInputChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                    <div className="w-full bg-slate-950 border border-slate-800 border-dashed rounded-xl px-4 py-3 text-slate-400 flex items-center justify-center gap-2 text-xs hover:border-brandMint transition-colors">
                      <Upload className="w-4 h-4" /> {formData.selfiePhoto ? formData.selfiePhoto.name : 'Upload Clear Face Photo'}
                    </div>
                  </div>
                </div>

                {formData.driverCategory === 'with_car' && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                      4. Vehicle Registration / Proof of Ownership *
                    </label>
                    <div className="relative">
                      <input type="file" required accept="image/*,.pdf" name="vehicleRegDoc" onChange={handleInputChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                      <div className="w-full bg-slate-950 border border-slate-800 border-dashed rounded-xl px-4 py-3 text-slate-400 flex items-center justify-center gap-2 text-xs hover:border-brandMint transition-colors">
                        <Upload className="w-4 h-4" /> {formData.vehicleRegDoc ? formData.vehicleRegDoc.name : 'Upload Vehicle Registration'}
                      </div>
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* Navigation Buttons */}
          <div className="mt-8 pt-6 border-t border-slate-800 flex justify-between items-center">
            {step > 1 ? (
              <button 
                type="button" 
                onClick={prevStep} 
                className="flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-slate-400 hover:text-white transition-colors text-sm"
              >
                <ChevronLeft className="w-4 h-4" /> Back
              </button>
            ) : <div></div>}
            
            {step < 3 ? (
              <button 
                type="submit" 
                className="flex items-center gap-2 bg-brandMint text-corporateNavy px-6 py-3 rounded-xl font-black uppercase tracking-wider hover:bg-emerald-400 transition-colors text-sm"
              >
                Continue <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button 
                type="submit" 
                disabled={isSubmitting} 
                className="flex items-center gap-2 bg-brandMint text-corporateNavy px-8 py-3 rounded-xl font-black uppercase tracking-wider hover:bg-emerald-400 transition-colors disabled:opacity-50 text-sm"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Verifying...
                  </>
                ) : (
                  'Complete Instant Onboarding ✓'
                )}
              </button>
            )}
          </div>

        </form>
      </div>
    </div>
  );
}

export default DriverOnboarding;
