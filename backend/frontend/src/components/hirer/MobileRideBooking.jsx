import React, { useState } from 'react';
import {
  ArrowDownUp,
  CalendarClock,
  CarFront,
  MapPin,
  Navigation,
  ShieldCheck,
  Plus,
  Trash2,
  Wind,
  VolumeX,
  Dog,
  UserCheck,
  Building2,
  Users,
  Wallet,
  CreditCard,
  Banknote,
  Sparkles,
  Check
} from 'lucide-react';
import api from '../../api/axios';
import MapLocationPickerModal from '../common/MapLocationPickerModal';

const VEHICLES = [
  { id: 'standard', label: 'Standard', desc: 'Everyday clean & reliable transport', baseFare: 3500 },
  { id: 'executive', label: 'Executive', desc: 'Premium comfort & vetted chauffeur', baseFare: 7500 },
  { id: 'luxury', label: 'VIP / Escort', desc: 'Luxury armored & executive convoy', baseFare: 25000 },
];

function localDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export default function MobileRideBooking() {
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [stops, setStops] = useState([]); // [{ id, address }]
  const [offer, setOffer] = useState('3500');
  const [vehicleType, setVehicleType] = useState('standard');
  const [paymentMethod, setPaymentMethod] = useState('wallet');

  // Ride Preferences matching Mobile App
  const [ridePreferences, setRidePreferences] = useState({
    ac: true,
    quiet: false,
    petFriendly: false,
    femaleDriverOnly: false,
    corporateAccount: false,
  });

  // Book For Other
  const [bookForOther, setBookForOther] = useState(false);
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');

  // Scheduling
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledDate, setScheduledDate] = useState(localDate());
  const [scheduledTime, setScheduledTime] = useState('09:00');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [mapField, setMapField] = useState(null); // 'pickup' | 'dropoff' | stop.id

  const swapLocations = () => {
    setPickup(dropoff);
    setDropoff(pickup);
  };

  const togglePref = (key) => {
    setRidePreferences((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectVehicle = (veh) => {
    setVehicleType(veh.id);
    setOffer(String(veh.baseFare));
  };

  const adjustFare = (amount) => {
    const current = Number(offer) || 3500;
    const next = Math.max(1000, current + amount);
    setOffer(String(next));
  };

  const addStop = () => {
    if (stops.length >= 3) return;
    setStops([...stops, { id: 'stop_' + Date.now(), address: '' }]);
  };

  const removeStop = (id) => {
    setStops(stops.filter((s) => s.id !== id));
  };

  const updateStopAddress = (id, address) => {
    setStops(stops.map((s) => (s.id === id ? { ...s, address } : s)));
  };

  const submitRequest = async (event) => {
    event.preventDefault();
    setError('');
    setConfirmation('');

    if (!pickup.trim() || !dropoff.trim()) {
      setError('Please provide both pickup and destination locations.');
      return;
    }

    setSubmitting(true);

    try {
      const scheduledAt = isScheduled
        ? new Date(`${scheduledDate}T${scheduledTime}`).toISOString()
        : undefined;

      const stopAddresses = stops.map((s) => s.address.trim()).filter(Boolean);

      const response = await api.post('/bookings', {
        booking_mode: 'open_ride',
        pickup_location: pickup.trim(),
        dropoff_location: dropoff.trim(),
        agreed_rate: Number(offer),
        offer_price: Number(offer),
        pricing_type: 'trip',
        vehicle_type: vehicleType,
        payment_method: paymentMethod,
        title: `Ride request: ${pickup.trim()} to ${dropoff.trim()}`,
        is_scheduled: isScheduled,
        ...(scheduledAt ? { scheduled_at: scheduledAt } : {}),
        stops: stopAddresses,
        book_for_other: bookForOther,
        passenger_name: bookForOther ? passengerName.trim() : null,
        passenger_phone: bookForOther ? passengerPhone.trim() : null,
        ride_preferences: ridePreferences,
        special_requirements: {
          preferences: ridePreferences,
          air_conditioning: ridePreferences.ac,
          quiet_ride: ridePreferences.quiet,
          pet_friendly: ridePreferences.petFriendly,
          female_driver_only: ridePreferences.femaleDriverOnly,
          corporate_account: ridePreferences.corporateAccount,
        },
      });

      const bookingId = response.data?.booking?.id || response.data?.data?.id;
      setConfirmation(
        response.data?.message ||
          (bookingId
            ? `Ride request #${bookingId} broadcasted sharp sharp to nearby verified drivers!`
            : 'Ride request broadcasted sharp sharp to nearby verified drivers!')
      );
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Ride request could not be sent. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-4 text-slate-100">
      <header className="mb-5">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-400">On-Demand Rides & Chauffeurs</span>
          <span className="text-xs text-slate-500">• PWA & Web Edition</span>
        </div>
        <h2 className="mt-1 text-2xl font-black tracking-tight text-white">Where are you heading?</h2>
        <p className="mt-1 text-xs text-slate-400 leading-relaxed">
          Set pickup, destination, and your ride preferences. Nearby verified drivers respond instantly.
        </p>
      </header>

      <form onSubmit={submitRequest} className="space-y-4">
        {/* ROUTE SECTION */}
        <section className="relative rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
          <div className="absolute bottom-[4.6rem] left-[1.65rem] top-[3.9rem] border-l border-dashed border-slate-600" aria-hidden="true" />

          {/* Pickup */}
          <LocationInput
            label="Pickup Location"
            value={pickup}
            onChange={setPickup}
            onPickMap={() => setMapField('pickup')}
            icon={MapPin}
            iconClass="text-emerald-400"
            placeholder="Enter pickup point (e.g. Victoria Island, Lagos)"
          />

          {/* Intermediate Stops */}
          {stops.map((stop, index) => (
            <div key={stop.id} className="mt-3 border-t border-slate-800/80 pt-3 relative flex items-center gap-2">
              <div className="flex-1">
                <LocationInput
                  label={`Stop ${index + 1}`}
                  value={stop.address}
                  onChange={(val) => updateStopAddress(stop.id, val)}
                  onPickMap={() => setMapField(stop.id)}
                  icon={Navigation}
                  iconClass="text-amber-400"
                  placeholder="Intermediate stop address"
                />
              </div>
              <button
                type="button"
                onClick={() => removeStop(stop.id)}
                className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                title="Remove Stop"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}

          {/* Swap Button */}
          <button
            type="button"
            onClick={swapLocations}
            disabled={!pickup && !dropoff}
            aria-label="Swap pickup and destination"
            className="absolute right-4 top-1/2 z-10 -translate-y-1/2 rounded-full border border-slate-700 bg-slate-950 p-2 text-slate-300 transition hover:border-emerald-400 hover:text-emerald-300 disabled:opacity-40"
          >
            <ArrowDownUp className="h-4 w-4" />
          </button>

          {/* Destination */}
          <div className="mt-3 border-t border-slate-800 pt-3">
            <LocationInput
              label="Destination"
              value={dropoff}
              onChange={setDropoff}
              onPickMap={() => setMapField('dropoff')}
              icon={Navigation}
              iconClass="text-rose-300"
              placeholder="Where to? (e.g. Murtala Muhammed Airport)"
            />
          </div>

          {/* Add Stop Button */}
          {stops.length < 3 && (
            <div className="mt-3 pt-2 border-t border-slate-800/40 flex justify-end">
              <button
                type="button"
                onClick={addStop}
                className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Stop & Continue
              </button>
            </div>
          )}
        </section>

        {/* VEHICLE TIER SELECTOR */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
          <div className="mb-3 flex items-center justify-between text-xs font-bold text-white">
            <div className="flex items-center gap-2">
              <CarFront className="h-4 w-4 text-emerald-400" />
              <span>Choose Vehicle Category</span>
            </div>
            <span className="text-[10px] text-slate-400 uppercase font-mono">Verified Fleet</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {VEHICLES.map((vehicle) => {
              const isSelected = vehicleType === vehicle.id;
              return (
                <button
                  key={vehicle.id}
                  type="button"
                  onClick={() => handleSelectVehicle(vehicle)}
                  className={`rounded-xl border p-3 text-left transition select-none ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-500/10 text-white ring-1 ring-emerald-500'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <p className="text-xs font-black text-white">{vehicle.label}</p>
                  <p className="mt-1 text-[10px] text-slate-400 line-clamp-2">{vehicle.desc}</p>
                  <p className="mt-2 text-xs font-bold text-emerald-400 font-mono">
                    ₦{vehicle.baseFare.toLocaleString()}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* RIDE PREFERENCES SECTION (ALIGNED TO MOBILE APP) */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
          <div className="mb-2 flex items-center justify-between text-xs font-bold text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <span>Ride Preferences</span>
            </div>
            <span className="text-[10px] text-emerald-400 uppercase tracking-widest font-mono">Executive Cabin</span>
          </div>
          <p className="text-[11px] text-slate-400 mb-3">
            Customise your trip experience. Drivers honour selected preferences.
          </p>

          <div className="space-y-2">
            {/* 1. AC */}
            <div
              onClick={() => togglePref('ac')}
              className={`p-3 rounded-xl border cursor-pointer transition select-none flex items-center justify-between ${
                ridePreferences.ac
                  ? 'bg-sky-500/10 border-sky-500/30 text-white'
                  : 'bg-slate-950/40 border-white/5 text-slate-400 hover:border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${ridePreferences.ac ? 'bg-sky-500/20 text-sky-400' : 'bg-slate-800 text-slate-500'}`}>
                  <Wind className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Air Conditioning Preferred</div>
                  <div className="text-[10px] text-slate-400">Driver keeps AC turned on during trips</div>
                </div>
              </div>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${ridePreferences.ac ? 'bg-sky-500 border-sky-500 text-slate-950' : 'border-slate-700'}`}>
                {ridePreferences.ac && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>

            {/* 2. Quiet Ride */}
            <div
              onClick={() => togglePref('quiet')}
              className={`p-3 rounded-xl border cursor-pointer transition select-none flex items-center justify-between ${
                ridePreferences.quiet
                  ? 'bg-purple-500/10 border-purple-500/30 text-white'
                  : 'bg-slate-950/40 border-white/5 text-slate-400 hover:border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${ridePreferences.quiet ? 'bg-purple-500/20 text-purple-400' : 'bg-slate-800 text-slate-500'}`}>
                  <VolumeX className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Quiet Ride (No chatting)</div>
                  <div className="text-[10px] text-slate-400">Driver maintains silent executive cabin</div>
                </div>
              </div>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${ridePreferences.quiet ? 'bg-purple-500 border-purple-500 text-slate-950' : 'border-slate-700'}`}>
                {ridePreferences.quiet && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>

            {/* 3. Pet Friendly */}
            <div
              onClick={() => togglePref('petFriendly')}
              className={`p-3 rounded-xl border cursor-pointer transition select-none flex items-center justify-between ${
                ridePreferences.petFriendly
                  ? 'bg-amber-500/10 border-amber-500/30 text-white'
                  : 'bg-slate-950/40 border-white/5 text-slate-400 hover:border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${ridePreferences.petFriendly ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-500'}`}>
                  <Dog className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Pet Friendly</div>
                  <div className="text-[10px] text-slate-400">Permits small pets in vehicle</div>
                </div>
              </div>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${ridePreferences.petFriendly ? 'bg-amber-500 border-amber-500 text-slate-950' : 'border-slate-700'}`}>
                {ridePreferences.petFriendly && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>

            {/* 4. Female Driver Only */}
            <div
              onClick={() => togglePref('femaleDriverOnly')}
              className={`p-3 rounded-xl border cursor-pointer transition select-none flex items-center justify-between ${
                ridePreferences.femaleDriverOnly
                  ? 'bg-pink-500/10 border-pink-500/30 text-white'
                  : 'bg-slate-950/40 border-white/5 text-slate-400 hover:border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${ridePreferences.femaleDriverOnly ? 'bg-pink-500/20 text-pink-400' : 'bg-slate-800 text-slate-500'}`}>
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Female Driver Only</div>
                  <div className="text-[10px] text-slate-400">Prioritize verified female drivers</div>
                </div>
              </div>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${ridePreferences.femaleDriverOnly ? 'bg-pink-500 border-pink-500 text-slate-950' : 'border-slate-700'}`}>
                {ridePreferences.femaleDriverOnly && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>

            {/* 5. Corporate Account */}
            <div
              onClick={() => togglePref('corporateAccount')}
              className={`p-3 rounded-xl border cursor-pointer transition select-none flex items-center justify-between ${
                ridePreferences.corporateAccount
                  ? 'bg-blue-500/10 border-blue-500/30 text-white'
                  : 'bg-slate-950/40 border-white/5 text-slate-400 hover:border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${ridePreferences.corporateAccount ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-800 text-slate-500'}`}>
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Corporate / Business Account</div>
                  <div className="text-[10px] text-slate-400">Bill rides directly to your registered company</div>
                </div>
              </div>
              <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${ridePreferences.corporateAccount ? 'bg-blue-500 border-blue-500 text-slate-950' : 'border-slate-700'}`}>
                {ridePreferences.corporateAccount && <Check className="w-3 h-3 stroke-[3]" />}
              </div>
            </div>
          </div>
        </section>

        {/* FARE OFFER & NEGOTIATION */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="ride-offer" className="block text-xs font-bold text-white">
              Your Fare Offer (Negotiable)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => adjustFare(-500)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                -₦500
              </button>
              <button
                type="button"
                onClick={() => adjustFare(500)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                +₦500
              </button>
              <button
                type="button"
                onClick={() => adjustFare(1000)}
                className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-xs font-bold text-emerald-400"
              >
                +₦1k
              </button>
            </div>
          </div>

          <div className="flex items-center rounded-xl border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
            <span className="text-base font-black text-emerald-400">₦</span>
            <input
              id="ride-offer"
              type="number"
              min="1000"
              step="100"
              required
              value={offer}
              onChange={(event) => setOffer(event.target.value)}
              placeholder="Enter amount"
              className="w-full bg-transparent px-2 py-3 text-lg font-bold text-white outline-none placeholder:text-sm placeholder:font-normal placeholder:text-slate-500 font-mono"
            />
          </div>

          {/* Payment Method Selector */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { id: 'wallet', label: 'Wallet', icon: Wallet },
              { id: 'cash', label: 'Cash', icon: Banknote },
              { id: 'card', label: 'Direct Card', icon: CreditCard },
            ].map((pm) => (
              <button
                key={pm.id}
                type="button"
                onClick={() => setPaymentMethod(pm.id)}
                className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  paymentMethod === pm.id
                    ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <pm.icon className="w-3.5 h-3.5" />
                {pm.label}
              </button>
            ))}
          </div>
        </section>

        {/* BOOK FOR ANOTHER PASSENGER */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-400" />
              <div>
                <p className="text-sm font-bold text-white">Book for Someone Else</p>
                <p className="text-xs text-slate-400">Chauffeur will call the passenger directly.</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={bookForOther}
              onClick={() => setBookForOther(!bookForOther)}
              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-1 transition ${bookForOther ? 'bg-emerald-400' : 'bg-slate-700'}`}
            >
              <span className={`h-4 w-4 rounded-full bg-white transition-transform ${bookForOther ? 'translate-x-5' : ''}`} />
            </button>
          </div>

          {bookForOther && (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-slate-800 pt-3">
              <input
                type="text"
                required={bookForOther}
                value={passengerName}
                onChange={(e) => setPassengerName(e.target.value)}
                placeholder="Passenger full name"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="tel"
                required={bookForOther}
                value={passengerPhone}
                onChange={(e) => setPassengerPhone(e.target.value)}
                placeholder="Passenger mobile phone"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white font-mono"
              />
            </div>
          )}
        </section>

        {/* SCHEDULE FOR LATER */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-slate-400" />
              <div>
                <p className="text-sm font-bold text-white">Schedule for Later</p>
                <p className="text-xs text-slate-400">Leave off for instant pickup sharp sharp.</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isScheduled}
              aria-label="Schedule ride for later"
              onClick={() => setIsScheduled((enabled) => !enabled)}
              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-1 transition ${isScheduled ? 'bg-emerald-400' : 'bg-slate-700'}`}
            >
              <span className={`h-4 w-4 rounded-full bg-white transition-transform ${isScheduled ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          {isScheduled && (
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3">
              <label className="text-xs text-slate-400">
                Date
                <input
                  type="date"
                  min={localDate()}
                  required={isScheduled}
                  value={scheduledDate}
                  onChange={(event) => setScheduledDate(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="text-xs text-slate-400">
                Pickup time
                <input
                  type="time"
                  required={isScheduled}
                  value={scheduledTime}
                  onChange={(event) => setScheduledTime(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                />
              </label>
            </div>
          )}
        </section>

        <div className="flex items-start gap-2 px-1 text-xs text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <p>Your request is broadcasted live to verified nearby drivers. Confirm security PIN before entering the car.</p>
        </div>

        {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 text-sm text-rose-200">{error}</p>}
        {confirmation && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200 font-bold">{confirmation}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-2xl bg-emerald-400 px-4 py-4 text-sm font-black text-slate-950 shadow-xl shadow-emerald-500/20 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60 uppercase tracking-wider"
        >
          {submitting ? 'Broadcasting to Drivers Sharp Sharp...' : 'Find a Driver Sharp Sharp'}
        </button>
      </form>

      <MapLocationPickerModal
        isOpen={Boolean(mapField)}
        onClose={() => setMapField(null)}
        initialAddress={mapField === 'pickup' ? pickup : mapField === 'dropoff' ? dropoff : ''}
        onConfirm={({ address }) => {
          if (mapField === 'pickup') setPickup(address);
          else if (mapField === 'dropoff') setDropoff(address);
          else if (mapField) updateStopAddress(mapField, address);
          setMapField(null);
        }}
      />
    </div>
  );
}

function LocationInput({ label, value, onChange, onPickMap, icon: Icon, iconClass, placeholder }) {
  return (
    <div className="flex items-center gap-3">
      <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} />
      <label className="min-w-0 flex-1">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</span>
        <input
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="mt-1 w-full bg-transparent pr-8 text-sm text-white outline-none placeholder:text-slate-500"
        />
      </label>
      <button
        type="button"
        onClick={onPickMap}
        aria-label={`Choose ${label.toLowerCase()} on map`}
        title="Choose on map"
        className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-emerald-300"
      >
        <MapPin className="h-4 w-4" />
      </button>
    </div>
  );
}
