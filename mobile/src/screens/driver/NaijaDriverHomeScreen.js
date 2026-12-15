import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  Platform, 
  Alert,
  Animated,
  StyleSheet,
  Modal,
  ScrollView,
  AppState,
  BackHandler,
  Linking,
  Image
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { authService, driverService, radioService, extractArray, api, Storage } from '../../api/api';
import { 
  requestRecordingPermissionsAsync, 
  setAudioModeAsync, 
  createAudioPlayer,
  AudioModule,
  RecordingPresets
} from 'expo-audio';
import { useTheme } from '../../context/ThemeContext';
import { isGoogleMapsConfigured } from '../../utils/maps';
import * as Location from 'expo-location';
import OpenStreetMap from '../../components/OpenStreetMap';
import QualificationProgressCard from '../../components/QualificationProgressCard';
import { getDriverEligibility } from '../../services/eligibilityService';

// Safe MapView imports for native platforms
let MapView, Marker, Polyline, PROVIDER_GOOGLE;
if (Platform.OS !== 'web') {
  const Maps = require('react-native-maps');
  MapView = Maps.default;
  Marker = Maps.Marker;
  Polyline = Maps.Polyline;
  PROVIDER_GOOGLE = Maps.PROVIDER_GOOGLE;
}

const WHITE_GOOGLE_MAP_STYLE = [];

// High-contrast night navigation map style - ensures streets, highways, water and labels stand out vibrantly
const DARK_GOOGLE_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#192231' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0b1322' }, { weight: 3 }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#f1f5f9' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#00e588' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#94a3b8' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#243044' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#94a3b8' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#0e3a2f' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#334155' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#475569' }, { weight: 1 }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#f59e0b' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#b45309' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#10b981' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0284c7' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#bae6fd' }] },
];

// Haversine formula for distance calculation in kilometers
function calculateDistanceInKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

const REGIONAL_RADIO_CHANNELS = [
  { id: 'lagos_island', code: 'CH-01', frequency: 'CH-01', name: 'Island & Lekki Express', center: { latitude: 6.4311, longitude: 3.4285 }, coverage: 'VI, Ikoyi, Lekki Phase 1, Ajah', driversOnNet: 0 },
  { id: 'lagos_mainland', code: 'CH-02', frequency: 'CH-02', name: 'Lagos Mainland Grid', center: { latitude: 6.5950, longitude: 3.3450 }, coverage: 'Ikeja, Yaba, 3rd Mainland Bridge', driversOnNet: 0 },
  { id: 'abuja_fct', code: 'CH-03', frequency: 'CH-03', name: 'Abuja Federal Net', center: { latitude: 9.0765, longitude: 7.4753 }, coverage: 'Central Area, Maitama, Airport Rd', driversOnNet: 0 },
  { id: 'port_harcourt', code: 'CH-04', frequency: 'CH-04', name: 'Port Harcourt Hub', center: { latitude: 4.8156, longitude: 7.0498 }, coverage: 'GRA, Trans-Amadi, Aba Rd', driversOnNet: 0 },
  { id: 'sos_emergency', code: 'CH-09', frequency: 'CH-09 (SOS)', name: '🚨 SOS Tactical Net', center: null, coverage: 'Nationwide Road Hazard & Priority Comms', driversOnNet: 0 },
];


const extractStandards = (raw) => {
  if (!raw) return ['❄️ AC Mandatory', '🚭 Non-Smoking', '🧳 Luggage Help'];
  let reqs = raw.special_requirements || raw.ride_preferences || raw.requirements;
  if (typeof reqs === 'string') {
    try {
      reqs = JSON.parse(reqs);
    } catch (e) {
      if (reqs.includes(',')) {
        return reqs.split(',').map((s) => s.trim()).filter(Boolean);
      }
      return [reqs];
    }
  }
  if (Array.isArray(reqs) && reqs.length > 0) {
    return reqs;
  }
  if (typeof reqs === 'object' && reqs !== null) {
    const list = [];
    if (reqs.acPreferred || reqs.air_conditioning || reqs.ac) list.push('❄️ AC Mandatory');
    if (reqs.quietRide || reqs.quiet_ride || reqs.quiet) list.push('🤫 Quiet Cabin');
    if (reqs.nonSmoking || reqs.non_smoking) list.push('🚭 Non-Smoking');
    if (reqs.luggageAssistance || reqs.luggage_assistance) list.push('🧳 Luggage Help');
    if (reqs.highwayPreferred || reqs.highway_preferred) list.push('🛣️ Express Route');
    if (reqs.executiveSuited || reqs.executive_suited) list.push('👔 Suited Chauffeur');
    if (reqs.securityTrained || reqs.security_trained) list.push('🛡️ Security Trained');
    if (reqs.femaleDriverOnly || reqs.female_driver_only) list.push('👩 Female Chauffeur');
    if (reqs.petFriendly || reqs.pet_friendly) list.push('🐾 Pet Friendly');
    if (reqs.corporateAccount || reqs.corporate_account) list.push('💼 Corporate Account');
    if (list.length > 0) return list;
  }
  return ['❄️ AC Mandatory', '🚭 Non-Smoking', '🧳 Luggage Help'];
};

export default function NaijaDriverHomeScreen({ navigation }) {
  const [driverEligibility, setDriverEligibility] = useState(null);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [eligibilityError, setEligibilityError] = useState(null);

  const loadDriverEligibility = useCallback(async () => {
    setEligibilityLoading(true);
    setEligibilityError(null);
    try {
      const data = await getDriverEligibility();
      setDriverEligibility(data);
    } catch (err) {
      setEligibilityError('Unable to load verification status.');
    } finally {
      setEligibilityLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDriverEligibility();
  }, [loadDriverEligibility]);
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [isOnline, setIsOnline] = useState(true);
  const [user, setUser] = useState(null);
  const [driver, setDriver] = useState(null);
  const [driverCoord, setDriverCoord] = useState({ latitude: 6.4281, longitude: 3.4219 });
  const [driverLocationName, setDriverLocationName] = useState('Lagos, Nigeria');
  const [nearbyActivities, setNearbyActivities] = useState([]);

  // Active Trip In-App Navigation State
  const [activeTrip, setActiveTrip] = useState(null);
  const [initialTripDistance, setInitialTripDistance] = useState(null);

  // My Destination (Corridor Filter Mode)
  const [destinationActive, setDestinationActive] = useState(false);
  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationModalVisible, setDestinationModalVisible] = useState(false);
  const [inputDestination, setInputDestination] = useState('');

  useEffect(() => {
    const loadSavedDest = async () => {
      try {
        const [savedActive, savedAddr] = await Promise.all([
          Storage.getItemAsync('driver_destination_active'),
          Storage.getItemAsync('driver_destination_address'),
        ]);
        if (savedActive === 'true') {
          setDestinationActive(true);
        }
        if (savedAddr) {
          setDestinationAddress(savedAddr);
          setInputDestination(savedAddr);
        }
      } catch (e) {}
    };
    loadSavedDest();
  }, []);

  const handleToggleDestination = async (active, addressToSet) => {
    const targetAddr = (addressToSet !== undefined ? addressToSet : inputDestination).trim();
    if (active && !targetAddr) {
      Alert.alert('Destination Required', 'Please enter your destination address or choose a corridor shortcut.');
      return;
    }
    setDestinationActive(active);
    if (targetAddr) {
      setDestinationAddress(targetAddr);
    }
    setDestinationModalVisible(false);
    try {
      await Promise.all([
        Storage.setItemAsync('driver_destination_active', active ? 'true' : 'false'),
        Storage.setItemAsync('driver_destination_address', targetAddr || destinationAddress),
      ]);
    } catch (e) {}
    loadNearbyActivities(driverCoord);
  };

  const handleClearDestination = async () => {
    setDestinationActive(false);
    try {
      await Storage.setItemAsync('driver_destination_active', 'false');
    } catch (e) {}
    loadNearbyActivities(driverCoord);
  };

  // Corridor presets = places THIS driver has actually been (grouped GPS history
  // from the backend), never generic suggestions.
  const [corridorPresets, setCorridorPresets] = useState([]);
  useEffect(() => {
    let isMounted = true;
    const loadPresets = async () => {
      try {
        const res = await api.get('/drivers/destination-presets', { timeout: 8000 }).catch(() => null);
        const presets = res?.data?.data || [];
        if (isMounted && Array.isArray(presets) && presets.length > 0) {
          setCorridorPresets(presets);
        }
      } catch (e) {}
    };
    loadPresets();
    return () => { isMounted = false; };
  }, []);
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [isScanningActivities, setIsScanningActivities] = useState(false);

  // Load real-time Ride requests & Hire contracts around driver's coordinates
  const loadNearbyActivities = useCallback(async (coords) => {
    if (!coords?.latitude || !coords?.longitude) return;
    setIsScanningActivities(true);
    try {
      const isDriverWithoutCar = driver?.has_vehicle === false || driver?.service_mode === 'driver_only' || user?.driver?.has_vehicle === false || user?.driver?.service_mode === 'driver_only';

      const [ridesRes, jobsRes] = await Promise.all([
        !isDriverWithoutCar
          ? api.get('/marketplace/open-rides').catch(() => ({ data: { data: [] } }))
          : Promise.resolve({ data: { data: [] } }),
        api.get('/jobs', { params: { lat: coords.latitude, lng: coords.longitude } }).catch(() => ({ data: { data: [] } })),
      ]);
      const liveRides = extractArray(ridesRes);
      const liveJobs = extractArray(jobsRes);
      const activities = [];

      liveRides.forEach((r, idx) => {
        const lat = Number(r.pickup_lat || r.pickup_latitude || r.latitude);
        const lng = Number(r.pickup_lng || r.pickup_longitude || r.longitude);
        if (!lat || !lng) return; // Only real rides with real GPS coordinates
        const fareVal = Number(r.agreed_rate || r.fare || r.offer_price || 0);

        const isStayport = r.metadata?.partner === 'Stayport.ng' 
          || (typeof r.title === 'string' && r.title.toLowerCase().includes('stayport'))
          || (Array.isArray(r.special_requirements) && r.special_requirements.some(s => typeof s === 'string' && s.includes('Stayport')));

        activities.push({
          id: `ride_${r.id || idx}`,
          type: 'ride',
          isStayport: isStayport,
          title: isStayport
            ? `🏨 Stayport: ${r.pickup_address || r.pickup_location || 'Pickup'} → ${r.dropoff_address || r.dropoff_location || 'Hotel'}`
            : `${r.pickup_address || r.pickup_location || 'Pickup'} → ${r.dropoff_address || r.dropoff_location || 'Dropoff'}`,
          fare: fareVal > 0 ? `₦${fareVal.toLocaleString()}` : 'Negotiable',
          price: fareVal > 0 ? `₦${fareVal.toLocaleString()}` : 'Negotiable',
          distance: r.distance ? `${r.distance} km` : 'Near you',
          latitude: lat,
          longitude: lng,
          rawItem: r,
        });
      });

      liveJobs.forEach((j, idx) => {
        const lat = Number(j.latitude || j.lat || (coords.latitude + ((idx + 1) * 0.004)));
        const lng = Number(j.longitude || j.lng || (coords.longitude + ((idx + 1) * 0.003)));
        const salaryVal = Number(j.daily_rate || j.monthly_rate || j.salary || j.offered_salary || 0);
        const label = salaryVal > 0 ? (j.daily_rate ? `₦${salaryVal.toLocaleString()}/day` : `₦${salaryVal.toLocaleString()}/mo`) : 'Negotiable';
        activities.push({
          id: `hire_${j.id || idx}`,
          type: 'hire',
          title: j.title || `${j.location || j.city || 'Driver'} Hire Contract`,
          fare: label,
          price: label,
          distance: j.distance ? `${j.distance} km` : 'Local Hire',
          latitude: lat,
          longitude: lng,
          rawItem: j,
        });
      });

      setNearbyActivities(activities);
    } catch (e) {
      console.log('Error loading nearby activities:', e);
    } finally {
      setIsScanningActivities(false);
    }
  }, [driver, user]);

  const handleSelectActivity = (act) => {
    setSelectedActivity(act);
    if (!act) return;
    const raw = act.rawItem || {};

    const isDriverWithoutCar = driver?.has_vehicle === false || driver?.service_mode === 'driver_only' || user?.driver?.has_vehicle === false || user?.driver?.service_mode === 'driver_only';

    if (act.type === 'ride' && isDriverWithoutCar) {
      Alert.alert(
        'Vehicle Required',
        'Your profile is registered as Driver Only (Chauffeur / Private Hire). On-demand rides require a registered, verified vehicle. You can apply for Private Hire contracts below.',
        [{ text: 'View Hire Contracts', onPress: () => navigation.navigate('Jobs') }]
      );
      return;
    }

    if (act.type === 'hire') {
      setActiveRequest({
        id: raw.id || act.id,
        type: 'hire',
        tier: (raw.vehicle_type || 'DRIVER HIRE').toUpperCase(),
        title: act.title || 'Driver Hire Contract',
        passenger: raw.employer_name || raw.user?.name || raw.company_name || 'Verified Employer',
        rating: '5.0',
        estFare: Number(raw.daily_rate || raw.monthly_rate || raw.salary || 0),
        pickup: raw.location || raw.address || raw.city || 'Service Location',
        dropoff: raw.schedule || raw.work_hours || 'Hire Contract Terms',
        distanceKm: '',
        pickupDistanceKm: '',
        pickupEtaMins: '',
        standards: ['Verified Employer', 'Direct Payout', '0% Commission'],
        perks: ['0% Commission', 'Direct Settlement', 'Contract Protection'],
        rawItem: raw,
      });
      setCountdownSeconds(30);
      return;
    }

    const isStayport = raw.metadata?.partner === 'Stayport.ng' 
      || (typeof raw.title === 'string' && raw.title.toLowerCase().includes('stayport'))
      || (Array.isArray(raw.special_requirements) && raw.special_requirements.some(s => typeof s === 'string' && s.includes('Stayport')));

    const standards = extractStandards(raw);
    if (isStayport && !standards.some(s => typeof s === 'string' && s.includes('Stayport'))) {
      standards.unshift('🏨 Stayport Partner Hotel');
    }

    setActiveRequest({
      id: raw.id || act.id,
      type: 'ride',
      isStayport: isStayport,
      tier: isStayport ? 'STAYPORT AIRPORT & HOTEL' : (raw.vehicle_type || 'RIDE REQUEST').toUpperCase(),
      title: isStayport ? '🏨 Stayport Airport & Hotel Pickup' : (act.title || 'Ride Dispatch Request'),
      passenger: isStayport 
        ? `${raw.metadata?.passenger?.name || raw.hirer?.user?.name || raw.passenger_name || 'Hotel Guest'} (Stayport.ng)`
        : (raw.hirer?.user?.name || raw.user?.name || raw.passenger_name || 'Verified Rider'),
      rating: raw.user?.rating ? String(raw.user.rating) : '5.0',
      estFare: Number(raw.agreed_rate || raw.fare || raw.offer_price || String(act.fare || '').replace(/[^0-9]/g, '') || 0),
      pickup: raw.pickup_address || raw.pickup_location || act.title?.split('→')[0]?.trim() || 'Pickup Point',
      dropoff: raw.dropoff_address || raw.dropoff_location || act.title?.split('→')[1]?.trim() || 'Destination',
      distanceKm: raw.distance || String(act.distance || '').replace(/[^0-9.]/g, '') || '',
      pickupDistanceKm: '',
      pickupEtaMins: '',
      standards: standards,
      perks: isStayport
        ? ['🏨 Stayport Guaranteed', '✈️ Flight Tracked', 'Direct Settlement', '0% Commission']
        : ['0% Commission', 'Verified Rider', 'Direct Settlement'],
      rawItem: raw,
    });
    setCountdownSeconds(25);
  };

  // Request & Fetch real GPS location on mount for Driver
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        // Google Play Store Location Disclosure
        const { status: existingStatus } = await Location.getForegroundPermissionsAsync();
        if (existingStatus !== 'granted') {
          await new Promise((resolve) => {
            Alert.alert(
              'Location Access Required',
              'OgaDriver Partner collects your location data to show you nearby ride dispatches and route navigation when you are online.',
              [{ text: 'Continue', onPress: resolve }]
            );
          });
        }
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (isMounted && loc?.coords) {
            const coords = {
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
            };
            setDriverCoord(coords);
            loadNearbyActivities(coords);
            if (mapRef.current && mapRef.current.animateToRegion) {
              mapRef.current.animateToRegion({
                latitude: coords.latitude,
                longitude: coords.longitude,
                latitudeDelta: 0.035,
                longitudeDelta: 0.035,
              }, 700);
            }
            try {
              const geo = await Location.reverseGeocodeAsync(coords);
              if (geo && geo.length > 0) {
                const place = geo[0];
                const formatted = [place.name, place.street, place.subregion || place.city || place.region]
                  .filter(Boolean)
                  .join(', ');
                if (formatted) setDriverLocationName(formatted);
              }
            } catch (e) {}
          }
        }
      } catch (err) {
        console.log('Driver location error:', err);
      }
    })();
    return () => { isMounted = false; };
  }, []);

  // Proximity Walkie-Talkie & Half-Duplex State
  const [isTalking, setIsTalking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [talkDuration, setTalkDuration] = useState(0);
  const [radioModalVisible, setRadioModalVisible] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState('lagos_mainland');
  const [floorStatus, setFloorStatus] = useState('idle'); // 'idle' | 'transmitting' | 'busy'
  const [activeSpeaker, setActiveSpeaker] = useState(null);
  const [recentChatter, setRecentChatter] = useState([]);
  const recordingRef = useRef(null);
  const soundRef = useRef(null);
  const recordStartTimeRef = useRef(0);
  const lastPolledMessageIdRef = useRef(0);
  const [playingMessageId, setPlayingMessageId] = useState(null);

  // Tactical Walkie-Talkie Channels (Push-To-Talk / Two-Way Driver Comms)
  const [radioChannels, setRadioChannels] = useState(REGIONAL_RADIO_CHANNELS);
  const [channelDistances, setChannelDistances] = useState({});
  const [autoConnectedNotice, setAutoConnectedNotice] = useState(null);
  const mapRef = useRef(null);

  // Audio permissions & mode setup for walkie-talkie
  useEffect(() => {
    try {
      requestRecordingPermissionsAsync().catch(() => {});
      setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      }).catch(() => {});
    } catch (e) {}

    return () => {
      try {
        if (soundRef.current) {
          if (soundRef.current.remove) soundRef.current.remove();
          else if (soundRef.current.pause) soundRef.current.pause();
        }
        if (recordingRef.current) {
          if (recordingRef.current.stop) recordingRef.current.stop().catch(() => {});
        }
      } catch (e) {}
    };
  }, []);

  // Real-time channel polling & incoming voice auto-playback
  useEffect(() => {
    if (!radioModalVisible && isMuted) return;

    const pollRadio = async () => {
      try {
        const res = await radioService.getStatus(selectedChannel);
        const data = res?.data || {};

        if (data.recent_chatter && Array.isArray(data.recent_chatter)) {
          setRecentChatter(data.recent_chatter);

          // Check for incoming voice burst to auto-play
          if (data.recent_chatter.length > 0) {
            const latest = data.recent_chatter[0];
            const currentDriverFirst = user?.name ? user.name.split(' ')[0] : 'You';
            if (
              lastPolledMessageIdRef.current > 0 &&
              latest.id > lastPolledMessageIdRef.current &&
              latest.audio_url &&
              latest.driver !== currentDriverFirst &&
              !isMuted
            ) {
              // Auto-play incoming transmission
              playAudioBurst(latest.audio_url, latest.id, latest.driver);
            }
            lastPolledMessageIdRef.current = Math.max(
              lastPolledMessageIdRef.current,
              latest.id || 0
            );
          }
        }

        if (data.floor_status) {
          if (!isTalking) {
            setFloorStatus(data.floor_status);
            setActiveSpeaker(data.active_speaker || null);
          }
        }

        // Send listener heartbeat
        radioService.sendHeartbeat(selectedChannel).catch(() => {});
      } catch (err) {}
    };

    pollRadio();
    const interval = setInterval(pollRadio, 3500);
    return () => clearInterval(interval);
  }, [selectedChannel, radioModalVisible, isMuted, isTalking, user]);

  const playAudioBurst = async (audioUrl, messageId, speakerName) => {
    if (!audioUrl) return;
    try {
      if (soundRef.current) {
        try {
          if (soundRef.current.remove) soundRef.current.remove();
          else if (soundRef.current.pause) soundRef.current.pause();
        } catch (err) {}
        soundRef.current = null;
      }
      setPlayingMessageId(messageId);
      const player = createAudioPlayer(audioUrl);
      soundRef.current = player;
      player.play();
      
      if (player.addListener) {
        player.addListener('playbackStatusUpdate', (status) => {
          if (status?.isLoaded && status?.didJustFinish) {
            setPlayingMessageId(null);
            try { player.remove(); } catch (e) {}
            soundRef.current = null;
          }
        });
      }
    } catch (e) {
      setPlayingMessageId(null);
    }
  };

  const handlePlayAudio = async (chat) => {
    if (!chat.audio_url) {
      Alert.alert('Audio Unavailable', 'No voice recording found for this transmission.');
      return;
    }
    if (playingMessageId === chat.id) {
      if (soundRef.current) {
        try {
          if (soundRef.current.remove) soundRef.current.remove();
          else if (soundRef.current.pause) soundRef.current.pause();
        } catch (e) {}
        soundRef.current = null;
      }
      setPlayingMessageId(null);
    } else {
      playAudioBurst(chat.audio_url, chat.id, chat.driver);
    }
  };

  // Tap handler for single-tap mute / double-tap console
  const lastTapRef = useRef(0);
  const singleTapTimeoutRef = useRef(null);

  const activeChannelInfo = radioChannels.find(c => c.id === selectedChannel) || radioChannels[0];
  // Automatic Distance-Based Radio Channel Tuning
  useEffect(() => {
    if (!driverCoord || !driverCoord.latitude) return;
    const distMap = {};
    const regional = radioChannels.filter(c => c.center);
    let closestChannel = null;
    let minDistance = Infinity;

    regional.forEach(c => {
      const dist = calculateDistanceInKm(
        driverCoord.latitude,
        driverCoord.longitude,
        c.center.latitude,
        c.center.longitude
      );
      distMap[c.id] = dist;
      if (dist < minDistance) {
        minDistance = dist;
        closestChannel = c;
      }
    });

    setChannelDistances(distMap);

    if (closestChannel && closestChannel.id !== selectedChannel) {
      setSelectedChannel(closestChannel.id);
      setAutoConnectedNotice(`Auto-connected: ${closestChannel.code} • ${closestChannel.name} (${minDistance} km away)`);
      setTimeout(() => setAutoConnectedNotice(null), 4000);
    }
  }, [driverCoord.latitude, driverCoord.longitude]);

  // Pulse & Audio Waveform animations
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const waveAnim1 = useRef(new Animated.Value(6)).current;
  const waveAnim2 = useRef(new Animated.Value(14)).current;
  const waveAnim3 = useRef(new Animated.Value(10)).current;
  const waveAnim4 = useRef(new Animated.Value(18)).current;

  // Countdown seconds for incoming dispatch offers (15s down to 0)
  const [countdownSeconds, setCountdownSeconds] = useState(15);

  // Incoming Live Ride / Hire Request (Dynamic & tailored to vehicle, subscription & boost)
  const [activeRequest, setActiveRequest] = useState(null);

  // Android hardware back button handler (safely placed after state declarations)
  useEffect(() => {
    const onHardwareBack = () => {
      if (radioModalVisible) {
        setRadioModalVisible(false);
        return true;
      }
      if (activeRequest) {
        setActiveRequest(null);
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onHardwareBack);
    return () => sub.remove();
  }, [radioModalVisible, activeRequest]);

  useEffect(() => {
    loadProfile();
    // Pass GPS coords so the backend adds the ~20km "Nearby Drivers" zone channel
    // (re-runs once location resolves, replacing the default fallback zone).
    radioService.getChannels(driverCoord)
      .then(res => {
        const list = extractArray(res);
        if (list.length > 0) {
          setRadioChannels(list.map(c => ({
            id: c.id,
            code: c.channel_code || c.code || 'CH-01',
            frequency: c.frequency || c.channel_code || 'CH-01',
            name: c.name || 'Tactical Channel',
            coverage: c.coverage || 'Metropolitan Grid',
            driversOnNet: c.active_drivers_on_net || c.active_listeners || 1,
          })));
        }
      })
      .catch(() => {});
  }, [driverCoord.latitude, driverCoord.longitude]);

  // Live offer countdown timer (15s down to 0; disappears when countdown hits 0)
  useEffect(() => {
    let timer;
    if (isOnline && activeRequest) {
      timer = setInterval(() => {
        setCountdownSeconds(prev => {
          if (prev <= 1) {
            setActiveRequest(null);
            return 15;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      setCountdownSeconds(15);
    }
    return () => clearInterval(timer);
  }, [isOnline, activeRequest]);

  // Live Ride Dispatch Checker when driver is ONLINE (Strictly Rides only on Partner Home)
  const fetchLiveDispatches = async () => {
    if (!isOnline) {
      setActiveRequest(null);
      return;
    }
    try {
      const res = await api.get('/marketplace/open-rides');
      const openRides = extractArray(res);
      if (openRides.length > 0) {
        const topRide = openRides[0];
        setActiveRequest({
          id: topRide.id,
          type: 'ride',
          tier: (topRide.vehicle_type || 'RIDE DISPATCH').toUpperCase(),
          passenger: topRide.user?.name || topRide.passenger_name || 'Verified Rider',
          rating: topRide.user?.rating ? String(topRide.user.rating) : 'New',
          title: topRide.title || 'Ride Request',
          pickup: topRide.pickup_address || topRide.pickup_location || 'Pickup Location',
          dropoff: topRide.dropoff_address || topRide.dropoff_location || 'Destination',
          estFare: Number(topRide.agreed_rate || topRide.fare || topRide.offer_price || 0),
          distanceKm: topRide.distance || '',
          pickupDistanceKm: '',
          pickupEtaMins: '',
          isBoosted: false,
          subscriptionTag: 'PARTNER RIDE: 0% COMMISSION',
          standards: extractStandards(topRide),
          perks: ['0% Commission', 'Verified Rider', 'Direct Settlement']
        });
        setCountdownSeconds(25);
      }
    } catch (e) {
      // Keep radar cleanly listening with no simulated mock data
    }
  };

  useEffect(() => {
    if (isOnline) {
      fetchLiveDispatches();
      const pollTimer = setInterval(fetchLiveDispatches, 25000);
      return () => clearInterval(pollTimer);
    } else {
      setActiveRequest(null);
    }
  }, [isOnline]);

  // Background AppState listener
  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', nextAppState => {
      if (nextAppState.match(/inactive|background/) && isOnline) {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            new Notification('OgaDriver Ride Radar Active', {
              body: '🚗 Listening for live ride requests near your location.',
              icon: '/icon-192x192.png'
            });
          }
        }
      }
    });

    return () => {
      appStateSub.remove();
    };
  }, [isOnline, driver]);

  // Audio wave oscillating animation during transmission or receiving
  useEffect(() => {
    let waveLoop;
    if (isTalking || floorStatus === 'busy') {
      waveLoop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(waveAnim1, { toValue: 24, duration: 180, useNativeDriver: false }),
            Animated.timing(waveAnim1, { toValue: 6, duration: 180, useNativeDriver: false }),
          ]),
          Animated.sequence([
            Animated.timing(waveAnim2, { toValue: 8, duration: 220, useNativeDriver: false }),
            Animated.timing(waveAnim2, { toValue: 28, duration: 220, useNativeDriver: false }),
          ]),
          Animated.sequence([
            Animated.timing(waveAnim3, { toValue: 30, duration: 160, useNativeDriver: false }),
            Animated.timing(waveAnim3, { toValue: 8, duration: 160, useNativeDriver: false }),
          ]),
          Animated.sequence([
            Animated.timing(waveAnim4, { toValue: 10, duration: 200, useNativeDriver: false }),
            Animated.timing(waveAnim4, { toValue: 26, duration: 200, useNativeDriver: false }),
          ]),
        ])
      );
      waveLoop.start();
    } else {
      waveAnim1.setValue(6);
      waveAnim2.setValue(14);
      waveAnim3.setValue(10);
      waveAnim4.setValue(18);
    }
    return () => {
      if (waveLoop) waveLoop.stop();
    };
  }, [isTalking, floorStatus]);

  // Talking Timer (15s Max Safety Timeout per burst)
  useEffect(() => {
    let interval;
    if (isTalking) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 350, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
        ])
      ).start();

      interval = setInterval(() => {
        setTalkDuration(d => {
          if (d >= 14) {
            // Safety auto-cutoff after 15 seconds
            handleHoldEnd();
            Alert.alert('15s Limit Reached', 'Transmission burst ended (15s max limit) to keep channel open for other drivers.');
            return 0;
          }
          return d + 1;
        });
      }, 1000);
    } else {
      pulseAnim.setValue(1);
      setTalkDuration(0);
    }
    return () => clearInterval(interval);
  }, [isTalking]);

  const loadProfile = async () => {
    try {
      const userData = await authService.getUser();
      setUser(userData);
      if (userData?.driver?.id) {
        const driverData = await driverService.getProfile(userData.driver.id);
        setDriver(driverData.data);
      }
    } catch (e) {
      console.log('Error loading profile:', e);
    }
  };

  // 1. Online / Offline toggle
  const handleToggleOnline = async () => {
    const nextState = !isOnline;
    setIsOnline(nextState);
    try {
      if (driver?.id) {
        const res = await driverService.toggleOnline(driver.id);
        if (typeof res.data?.is_online === 'boolean') {
          setIsOnline(res.data.is_online);
        }
      }
    } catch (err) {
      // Keep local online state responsive for both Ride & Hire partners
    }
  };

  // 2. Half-Duplex Push-to-Talk (PTT) with Strict Floor Arbitration
  const handleHoldStart = async () => {
    if (!isOnline) {
      Alert.alert('Offline', 'Go online first to use Oga Walkie-Talkie (PTT).');
      return;
    }

    // Collision Check: If another driver is already speaking on this channel!
    if (floorStatus === 'busy' && activeSpeaker && !isTalking) {
      Alert.alert(
        '⚠️ Frequency Occupied',
        `Driver ${activeSpeaker.name} is currently transmitting on ${activeChannelInfo.frequency}.\n\nTwo drivers cannot speak at the same time to prevent audio collision. Floor is locked until their transmission finishes.`
      );
      return;
    }

    try {
      // Ensure microphone permission
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone Access Needed', 'Please allow microphone access in device settings to use the tactical walkie-talkie.');
        return;
      }

      // Stop any audio currently playing
      if (soundRef.current) {
        try {
          if (soundRef.current.remove) soundRef.current.remove();
          else if (soundRef.current.pause) soundRef.current.pause();
        } catch (e) {}
        soundRef.current = null;
        setPlayingMessageId(null);
      }

      // Request floor token from backend
      const res = await radioService.requestFloor(selectedChannel);
      if (res.success) {
        setFloorStatus('transmitting');
        setIsTalking(true);
        setActiveSpeaker({
          name: user?.name ? user.name.split(' ')[0] : 'You',
          location: 'On Route (GPS Active)',
          frequency: activeChannelInfo.frequency
        });

        // Configure audio session for high-clarity voice recording
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        }).catch(() => {});

        try {
          const rec = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
          // expo-audio requires prepare before record — without it record() throws
          // and the burst transmits silence/nothing.
          await rec.prepareToRecordAsync();
          rec.record();
          recordingRef.current = rec;
        } catch (recErr) {
          console.log('Recorder init error:', recErr);
        }
        recordStartTimeRef.current = Date.now();
      }
    } catch (err) {
      if (err?.response?.status === 409) {
        const speaker = err.response.data?.active_speaker;
        setFloorStatus('busy');
        setActiveSpeaker(speaker);
        Alert.alert(
          '⚠️ Channel Busy',
          `Frequency Occupied: Driver ${speaker?.name || 'Partner'} is currently on air. Two drivers cannot speak simultaneously.\n\nPlease wait for the airwaves to clear.`
        );
      } else {
        // Fallback local floor grant
        setFloorStatus('transmitting');
        setIsTalking(true);
        setActiveSpeaker({
          name: user?.name ? user.name.split(' ')[0] : 'You',
          location: 'On Route (GPS Active)',
          frequency: activeChannelInfo.frequency
        });
      }
    }
  };

  const handleHoldEnd = async () => {
    if (isTalking) {
      setIsTalking(false);
      setFloorStatus('idle');
      setActiveSpeaker(null);

      const rec = recordingRef.current;
      recordingRef.current = null;

      if (rec) {
        try {
          await rec.stop();
          const uri = rec.uri;
          const duration = Math.max(0.6, (Date.now() - recordStartTimeRef.current) / 1000);

          await setAudioModeAsync({
            allowsRecording: false,
            playsInSilentMode: true,
          }).catch(() => {});

          if (uri && duration >= 0.5) {
            const formData = new FormData();
            const filename = uri.split('/').pop() || 'voice_burst.m4a';
            formData.append('channel', selectedChannel);
            formData.append('duration', String(duration));
            formData.append('location_name', 'GPS Active Route');
            if (driverCoord?.latitude) {
              formData.append('lat', String(driverCoord.latitude));
              formData.append('lng', String(driverCoord.longitude));
            }
            formData.append('audio', {
              // RN FormData expects the file:// prefix on BOTH platforms —
              // stripping it on iOS breaks the upload.
              uri,
              type: 'audio/m4a',
              name: filename,
            });

            const res = await radioService.transmitVoiceBurst(formData);
            if (res?.data) {
              setRecentChatter(prev => [res.data, ...prev.filter(x => x.id !== res.data.id).slice(0, 19)]);
              lastPolledMessageIdRef.current = Math.max(lastPolledMessageIdRef.current, res.data.id || 0);
            }
          } else {
            await radioService.releaseFloor(selectedChannel);
          }
        } catch (e) {
          try { await radioService.releaseFloor(selectedChannel); } catch (err) {}
        }
      } else {
        try { await radioService.releaseFloor(selectedChannel); } catch (e) {}
      }
    }
  };

  const handleWalkieTap = () => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 280;

    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      // Double tap detected: cancel single tap mute toggle and open console
      if (singleTapTimeoutRef.current) {
        clearTimeout(singleTapTimeoutRef.current);
        singleTapTimeoutRef.current = null;
      }
      setRadioModalVisible(true);
    } else {
      // Single tap: toggle mute after delay
      singleTapTimeoutRef.current = setTimeout(() => {
        handleToggleMute();
      }, DOUBLE_TAP_DELAY);
    }
    lastTapRef.current = now;
  };

  const handleRecenterMap = () => {
    if (mapRef.current?.animateToRegion) {
      mapRef.current.animateToRegion({
        latitude: driverCoord.latitude,
        longitude: driverCoord.longitude,
        latitudeDelta: 0.035,
        longitudeDelta: 0.035,
      }, 800);
    }
  };

  const handleToggleMute = () => {
    setIsMuted(!isMuted);
    if (!isMuted) {
      setActiveSpeaker(null);
    }
  };

  const handleAcceptRequest = async () => {
    if (!activeRequest) return;

    if (activeRequest.type === 'job' || activeRequest.type === 'hire') {
      Alert.alert(
        'Application Submitted',
        `Your driver profile has been forwarded to ${activeRequest.passenger || activeRequest.employer || 'the employer'}. Opening contract details...`,
        [
          {
            text: 'View Job Details',
            onPress: () => {
              setActiveRequest(null);
              navigation.navigate('JobDetails', { jobId: activeRequest.id });
            }
          }
        ]
      );
    } else {
      // ON-DEMAND RIDE DISPATCH
      const raw = activeRequest.rawItem || {};
      const bookingId = raw.id || activeRequest.id;

      try {
        // 1. Call Backend API to accept the ride
        const res = await api.post(`/bookings/${bookingId}/accept`);
        const bookingData = res.data?.data || raw;

        // 2. Extract pickup and dropoff coords
        const pickupLat = Number(bookingData.pickup_latitude || bookingData.pickup_lat || activeRequest.latitude || 6.4281);
        const pickupLng = Number(bookingData.pickup_longitude || bookingData.pickup_lng || activeRequest.longitude || 3.4219);
        const dropoffLat = Number(bookingData.dropoff_latitude || bookingData.dropoff_lat || (pickupLat + 0.025));
        const dropoffLng = Number(bookingData.dropoff_longitude || bookingData.dropoff_lng || (pickupLng + 0.025));

        const initialDist = driverCoord ? calculateDistanceInKm(driverCoord.latitude, driverCoord.longitude, pickupLat, pickupLng) : 5.0;
        setInitialTripDistance(Math.max(0.5, initialDist));

        // 3. Set Active Trip state
        setActiveTrip({
          bookingId: bookingId,
          status: 'accepted',
          riderName: bookingData.hirer?.user?.name || bookingData.user?.name || activeRequest.passenger || 'Verified Rider',
          riderPhone: bookingData.hirer?.user?.phone || bookingData.user?.phone || '',
          riderPhoto: bookingData.hirer?.user?.avatar || bookingData.user?.avatar || null,
          pickupLocation: bookingData.pickup_location || bookingData.pickup_address || activeRequest.pickup || 'Pickup Point',
          dropoffLocation: bookingData.dropoff_location || bookingData.dropoff_address || activeRequest.dropoff || 'Destination',
          pickupCoords: { latitude: pickupLat, longitude: pickupLng },
          dropoffCoords: { latitude: dropoffLat, longitude: dropoffLng },
          fare: activeRequest.estFare || Number(bookingData.agreed_rate || bookingData.fare || 0),
          standards: activeRequest.standards || ['❄️ AC Mandatory', '🧳 Luggage Help'],
        });

        // 4. Remove from open activities and close dispatch card
        setActiveRequest(null);
        setNearbyActivities((prev) => prev.filter((a) => a.id !== activeRequest.id && a.rawItem?.id !== bookingId));

        // 5. Fit map to driver and pickup location
        if (mapRef.current && driverCoord) {
          mapRef.current.fitToCoordinates([
            driverCoord,
            { latitude: pickupLat, longitude: pickupLng }
          ], {
            edgePadding: { top: 120, right: 60, bottom: 280, left: 60 },
            animated: true,
          });
        }
      } catch (err) {
        console.log('Error accepting ride:', err);
        const msg = err.response?.data?.message || 'Could not claim this ride. It may have already been accepted by another driver.';
        Alert.alert('Ride Acceptance', msg);
        setActiveRequest(null);
      }
    }
  };

  const handleDriverArrived = async () => {
    if (!activeTrip) return;
    try {
      await api.post(`/bookings/${activeTrip.bookingId}/arrived`);
      setActiveTrip((prev) => ({ ...prev, status: 'arrived' }));
      Alert.alert('Arrived at Pickup', 'Rider has been notified that you have arrived at the pickup location.');
    } catch (e) {
      setActiveTrip((prev) => ({ ...prev, status: 'arrived' }));
    }
  };

  const handleStartTrip = async () => {
    if (!activeTrip) return;
    try {
      await api.post(`/bookings/${activeTrip.bookingId}/start`);
      const dropoff = activeTrip.dropoffCoords;
      const initialDropoffDist = driverCoord ? calculateDistanceInKm(driverCoord.latitude, driverCoord.longitude, dropoff.latitude, dropoff.longitude) : 8.0;
      setInitialTripDistance(Math.max(0.5, initialDropoffDist));

      setActiveTrip((prev) => ({ ...prev, status: 'in_progress' }));

      if (mapRef.current && driverCoord && dropoff) {
        mapRef.current.fitToCoordinates([
          driverCoord,
          dropoff
        ], {
          edgePadding: { top: 120, right: 60, bottom: 280, left: 60 },
          animated: true,
        });
      }
    } catch (e) {
      console.log('Error starting trip:', e);
      Alert.alert('Trip Start', 'Trip marked as started.');
      setActiveTrip((prev) => ({ ...prev, status: 'in_progress' }));
    }
  };

  const handleCompleteTrip = async () => {
    if (!activeTrip) return;
    Alert.alert(
      'Complete Trip',
      `Confirm trip completion? 100% of the agreed fare (₦${activeTrip.fare.toLocaleString()}) belongs to you (0% platform commission).`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Complete',
          onPress: async () => {
            try {
              await api.post(`/bookings/${activeTrip.bookingId}/complete`);
              Alert.alert('Trip Completed! 🎉', `Trip successfully finalized. ₦${activeTrip.fare.toLocaleString()} earned directly with 0% commission!`);
              setActiveTrip(null);
              setInitialTripDistance(null);
              loadNearbyActivities(driverCoord);
            } catch (e) {
              console.log('Error completing trip:', e);
              setActiveTrip(null);
              setInitialTripDistance(null);
            }
          }
        }
      ]
    );
  };

  const handleCancelTrip = () => {
    if (!activeTrip) return;
    Alert.alert(
      'Cancel Trip',
      'Are you sure you want to cancel this active trip? Frequent cancellations may affect your rating.',
      [
        { text: 'Keep Trip', style: 'cancel' },
        {
          text: 'Cancel Trip',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post(`/bookings/${activeTrip.bookingId}/cancel`, { reason: 'Driver cancelled' });
            } catch (e) {}
            setActiveTrip(null);
            setInitialTripDistance(null);
            loadNearbyActivities(driverCoord);
          }
        }
      ]
    );
  };

  const handleOpenExternalNavigation = () => {
    if (!activeTrip) return;
    const target = activeTrip.status === 'in_progress' ? activeTrip.dropoffCoords : activeTrip.pickupCoords;
    const targetAddress = activeTrip.status === 'in_progress' ? activeTrip.dropoffLocation : activeTrip.pickupLocation;
    const dest = target?.latitude ? `${target.latitude},${target.longitude}` : encodeURIComponent(targetAddress || 'Lagos');
    const navUrl = Platform.OS === 'android'
      ? `google.navigation:q=${dest}`
      : `maps://?daddr=${dest}`;
    Linking.openURL(navUrl).catch(() => {
      Alert.alert('Navigation Error', 'Could not open external navigation application.');
    });
  };

  const handleDeclineRequest = () => {
    setActiveRequest(null);
    setCountdownSeconds(15);
  };

  const currentTarget = activeTrip
    ? (activeTrip.status === 'in_progress' ? activeTrip.dropoffCoords : activeTrip.pickupCoords)
    : null;
  const currentDistanceKm = (activeTrip && driverCoord && currentTarget)
    ? calculateDistanceInKm(driverCoord.latitude, driverCoord.longitude, currentTarget.latitude, currentTarget.longitude)
    : 0;
  const currentEtaMins = Math.max(1, Math.round((currentDistanceKm / 30) * 60));
  const progressPercent = (activeTrip && initialTripDistance && initialTripDistance > 0)
    ? Math.max(5, Math.min(100, Math.round(((initialTripDistance - Math.min(initialTripDistance, currentDistanceKm)) / initialTripDistance) * 100)))
    : 35;

  return (
    <SafeAreaView style={styles.container}>
      {/* 1. FULL-SCREEN GOOGLE MAP BACKGROUND (NATIVE GOOGLE MAPS ON ANDROID / IOS) */}
      <View style={StyleSheet.absoluteFillObject}>
        {Platform.OS !== 'web' && MapView && isGoogleMapsConfigured() ? (
          <MapView
            ref={mapRef}
            provider={PROVIDER_GOOGLE}
            style={StyleSheet.absoluteFillObject}
            initialRegion={{
              latitude: driverCoord?.latitude || 6.4281,
              longitude: driverCoord?.longitude || 3.4219,
              latitudeDelta: 0.04,
              longitudeDelta: 0.04,
            }}
            customMapStyle={isDark ? DARK_GOOGLE_MAP_STYLE : WHITE_GOOGLE_MAP_STYLE}
            showsUserLocation={true}
            showsMyLocationButton={false}
            showsCompass={true}
            showsTraffic={true}
          >
            {driverCoord && (
              <Marker
                coordinate={driverCoord}
                title={user?.name || 'My Location'}
                description={driverLocationName}
                pinColor="#10b981"
              />
            )}

            {/* Active Trip Polyline & Target Marker */}
            {activeTrip && currentTarget && driverCoord && (
              <>
                {Polyline && (
                  <Polyline
                    coordinates={[driverCoord, currentTarget]}
                    strokeColor="#10b981"
                    strokeWidth={5}
                  />
                )}
                <Marker
                  coordinate={currentTarget}
                  title={activeTrip.status === 'in_progress' ? 'Dropoff Destination' : 'Pickup Point'}
                  description={activeTrip.status === 'in_progress' ? activeTrip.dropoffLocation : `Passenger: ${activeTrip.riderName}`}
                  pinColor={activeTrip.status === 'in_progress' ? '#f59e0b' : '#3b82f6'}
                />
              </>
            )}

            {!activeTrip && nearbyActivities
              .filter((act) => act && act.latitude != null && act.longitude != null && !isNaN(Number(act.latitude)) && !isNaN(Number(act.longitude)))
              .map((act) => (
                <Marker
                  key={String(act.id)}
                  coordinate={{ latitude: Number(act.latitude), longitude: Number(act.longitude) }}
                  title={act.title || 'Dispatch Opportunity'}
                  description={act.fare ? String(act.fare) : ''}
                  pinColor="#008751"
                  onPress={() => handleSelectActivity(act)}
                />
              ))}
          </MapView>
        ) : (
          <OpenStreetMap
            center={driverCoord}
            userLocation={driverCoord}
            driverCoord={driverCoord}
            driverName={user?.name || 'Active Driver Partner'}
            nearbyJobs={activeTrip ? [] : nearbyActivities}
            onJobSelect={handleSelectActivity}
            isDark={isDark}
            interactive={true}
          />
        )}
      </View>

      {/* 2B. ACTIVE TRIP IN-APP NAVIGATION & PROGRESS BAR HUD (TOP) */}
      {activeTrip && (
        <View
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 14,
            right: 14,
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.98)',
            borderColor: '#10b981',
            borderWidth: 1.5,
            borderRadius: 18,
            padding: 12,
            zIndex: 950,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981', marginRight: 6 }} />
              <Text style={{ color: '#10b981', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 }}>
                {activeTrip.status === 'in_progress'
                  ? 'TRIP IN PROGRESS 🚗'
                  : (activeTrip.status === 'arrived' ? 'ARRIVED AT PICKUP 📍' : 'EN ROUTE TO PICKUP 🧭')}
              </Text>
            </View>
            <Text style={{ color: isDark ? '#f8fafc' : '#0f172a', fontSize: 13, fontWeight: '800' }}>
              {currentDistanceKm} km • ~{currentEtaMins} mins
            </Text>
          </View>

          <Text
            style={{
              color: isDark ? '#ffffff' : '#0f172a',
              fontSize: 14,
              fontWeight: '700',
              marginBottom: 8,
            }}
            numberOfLines={1}
          >
            {activeTrip.status === 'in_progress'
              ? `Heading to: ${activeTrip.dropoffLocation}`
              : `Pickup: ${activeTrip.riderName} (${activeTrip.pickupLocation})`}
          </Text>

          {/* Real-time Percentage Progress Bar */}
          <View style={{ width: '100%', height: 7, backgroundColor: isDark ? '#334155' : '#e2e8f0', borderRadius: 4, overflow: 'hidden', marginBottom: 4 }}>
            <View
              style={{
                width: `${progressPercent}%`,
                height: '100%',
                backgroundColor: '#10b981',
                borderRadius: 4,
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: '600' }}>
              Navigation Progress
            </Text>
            <Text style={{ color: '#10b981', fontSize: 11, fontWeight: '800' }}>
              {progressPercent}% to {activeTrip.status === 'in_progress' ? 'Destination' : 'Pickup'}
            </Text>
          </View>
        </View>
      )}

      {/* 2. FLOATING ONLINE/OFFLINE PILL (TOP LEFT) */}
      {!activeTrip && (
        <View 
          style={[
            styles.floatingOnlineContainer,
            { top: Math.max(insets.top + 8, 14) },
            !isDark && {
              backgroundColor: '#ffffff',
              borderColor: '#e2e8f0',
              shadowColor: '#64748b',
            }
          ]}
        >
          <TouchableOpacity
            onPress={handleToggleOnline}
            style={[
              styles.onlineBtn,
              isOnline ? styles.onlineBtnActive : styles.onlineBtnInactive,
              !isDark && { backgroundColor: isOnline ? '#ecfdf5' : '#fff1f2' }
            ]}
            activeOpacity={0.8}
          >
            <View style={[styles.statusDot, { backgroundColor: isOnline ? '#10b981' : '#f43f5e' }]} />
            <Text style={[styles.statusText, { color: isOnline ? '#059669' : '#e11d48' }]}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* AUTO-CONNECTED DISTANCE NOTICE (TEMPORARY FLOATING TOAST) */}
      {autoConnectedNotice && (
        <View 
          style={[
            styles.autoChannelToast,
            { top: Math.max(insets.top + 56, 62) }
          ]}
        >
          <Ionicons name="radio" size={12} color="#00e588" style={{ marginRight: 5 }} />
          <Text style={styles.autoChannelToastText} numberOfLines={1}>
            {autoConnectedNotice}
          </Text>
        </View>
      )}

      {/* 3. FLOATING MAP UTILITY BUTTONS (TOP RIGHT: LOCATE, CALENDAR, JOBS) */}
      <View style={[styles.mapToolsContainer, { top: Math.max(insets.top + 8, 14) }]}>
        <TouchableOpacity 
          onPress={() => {
            handleRecenterMap();
            loadNearbyActivities(driverCoord);
          }}
          style={[
            styles.mapToolBtn,
            !isDark && { backgroundColor: '#ffffff', borderColor: '#e2e8f0' }
          ]}
          activeOpacity={0.7}
        >
          <Ionicons name="locate" size={18} color={isDark ? "#00e588" : "#059669"} />
        </TouchableOpacity>
        <TouchableOpacity 
          onPress={() => navigation.navigate('Schedule')}
          style={[
            styles.mapToolBtn, 
            { marginTop: 8 },
            !isDark && { backgroundColor: '#ffffff', borderColor: '#e2e8f0' }
          ]}
          activeOpacity={0.7}
        >
          <Ionicons name="calendar-outline" size={18} color={isDark ? "#00e588" : "#059669"} />
        </TouchableOpacity>
        <TouchableOpacity 
          onPress={() => navigation.navigate('Jobs')}
          style={[
            styles.mapToolBtn, 
            { marginTop: 8 },
            !isDark && { backgroundColor: '#ffffff', borderColor: '#e2e8f0' }
          ]}
          activeOpacity={0.7}
        >
          <Ionicons name="briefcase-outline" size={18} color={isDark ? "#00e588" : "#059669"} />
        </TouchableOpacity>

        {/* 4. MY DESTINATION (BELOW JOBS ICON) */}
        <TouchableOpacity 
          onPress={() => {
            setInputDestination(destinationAddress);
            setDestinationModalVisible(true);
          }}
          style={[
            styles.mapToolBtn, 
            { marginTop: 8 },
            destinationActive && { 
              backgroundColor: isDark ? 'rgba(0, 229, 136, 0.22)' : 'rgba(5, 150, 105, 0.15)',
              borderColor: isDark ? '#00e588' : '#059669',
              borderWidth: 1.5,
            },
            !isDark && !destinationActive && { backgroundColor: '#ffffff', borderColor: '#e2e8f0' }
          ]}
          activeOpacity={0.7}
        >
          <Ionicons 
            name={destinationActive ? "navigate-circle" : "navigate-circle-outline"} 
            size={20} 
            color={destinationActive ? (isDark ? "#00e588" : "#059669") : (isDark ? "#94a3b8" : "#64748b")} 
          />
        </TouchableOpacity>
      </View>

      {/* 2B. ACTIVE DESTINATION CORRIDOR PILL */}
      {destinationActive && !!destinationAddress && (
        <View 
          style={{
            position: 'absolute',
            top: Math.max(insets.top + 52, 60),
            left: 14,
            right: 82,
            zIndex: 30,
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.98)',
            borderColor: isDark ? '#00e588' : '#059669',
            borderWidth: 1,
            borderRadius: 14,
            paddingVertical: 7,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.15,
            shadowRadius: 4,
            elevation: 4
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
            <Ionicons name="navigate-circle" size={16} color={isDark ? "#00e588" : "#059669"} style={{ marginRight: 6 }} />
            <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
              Heading: <Text style={{ color: isDark ? '#00e588' : '#059669' }}>{destinationAddress}</Text>
            </Text>
          </View>
          <TouchableOpacity 
            onPress={handleClearDestination}
            style={{ 
              backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : 'rgba(239, 68, 68, 0.1)',
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 8
            }}
          >
            <Text style={{ color: '#ef4444', fontSize: 11, fontWeight: '700' }}>Clear</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 3B. IDLE PARTNER STATUS & LIVE RIDE DISPATCH HUD CARD */}
      {!activeRequest && !activeTrip && (
        <View
          style={{
            position: 'absolute',
            left: 14,
            right: 82,
            bottom: Math.max(insets.bottom + 14, 18),
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.96)',
            borderColor: isDark ? '#1e293b' : '#e2e8f0',
            borderWidth: 1,
            borderRadius: 20,
            padding: 13,
            zIndex: 900,
            elevation: 15,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 6 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: isOnline ? '#10b981' : '#f43f5e',
                  marginRight: 7,
                }}
              />
              <Text
                style={{
                  color: isDark ? '#ffffff' : '#0f172a',
                  fontSize: 13,
                  fontWeight: '700',
                  flexShrink: 1,
                }}
                numberOfLines={1}
              >
                {isOnline
                  ? (driver?.has_vehicle === false || driver?.service_mode === 'driver_only'
                      ? 'Online • Ready for Hire'
                      : (driver?.service_mode === 'driver_with_vehicle'
                          ? 'Online • Ready for Rides'
                          : 'Online • Ready for Rides & Hire'))
                  : 'Offline • Tap to Go Online'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                loadNearbyActivities(driverCoord);
                if (nearbyActivities.length > 0) {
                  handleSelectActivity(nearbyActivities[0]);
                } else {
                  navigation.navigate('Jobs');
                }
              }}
              style={{
                backgroundColor: isDark ? 'rgba(0, 229, 136, 0.15)' : '#ecfdf5',
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 10,
              }}
            >
              <Text style={{ color: isDark ? '#00e588' : '#059669', fontSize: 11, fontWeight: '700' }}>
                {driver?.has_vehicle === false || driver?.service_mode === 'driver_only'
                  ? `Hires (${nearbyActivities.length})`
                  : `Trips (${nearbyActivities.length})`}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="car-sport" size={13} color={isDark ? '#00e588' : '#059669'} style={{ marginRight: 5 }} />
            <Text
              style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 11, flex: 1 }}
              numberOfLines={1}
            >
              {driverLocationName} • Live dispatch & hire contracts in your city
            </Text>
          </View>
        </View>
      )}

      {/* 3C. ACTIVE TRIP BOTTOM CONTROLS & RIDER INFO CARD */}
      {activeTrip && (
        <View
          style={{
            position: 'absolute',
            left: 14,
            right: 14,
            bottom: Math.max(insets.bottom + 10, 16),
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.98)' : 'rgba(255, 255, 255, 0.98)',
            borderColor: isDark ? '#334155' : '#e2e8f0',
            borderWidth: 1.5,
            borderRadius: 22,
            padding: 16,
            zIndex: 960,
            elevation: 16,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.35,
            shadowRadius: 10,
          }}
        >
          {/* Rider profile row */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
              {activeTrip.riderPhoto ? (
                <Image
                  source={{ uri: activeTrip.riderPhoto }}
                  style={{ width: 44, height: 44, borderRadius: 22, marginRight: 10, borderWidth: 1.5, borderColor: '#10b981' }}
                />
              ) : (
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: '#10b981',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 10,
                  }}
                >
                  <Text style={{ color: '#ffffff', fontSize: 18, fontWeight: '800' }}>
                    {(activeTrip.riderName || 'R')[0].toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
                  {activeTrip.riderName}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                  <Ionicons name="star" size={13} color="#f59e0b" style={{ marginRight: 3 }} />
                  <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: '600' }}>
                    5.0 Verified Rider • 0% Commission
                  </Text>
                </View>
              </View>
            </View>

            {/* Quick Call Button */}
            {activeTrip.riderPhone ? (
              <TouchableOpacity
                onPress={() => Linking.openURL(`tel:${activeTrip.riderPhone}`).catch(() => {})}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: '#10b981',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="call" size={18} color="#ffffff" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Locations & Fare details */}
          <View
            style={{
              backgroundColor: isDark ? '#1e293b' : '#f8fafc',
              borderRadius: 14,
              padding: 10,
              marginBottom: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <Ionicons name="radio-button-on" size={14} color="#10b981" style={{ marginRight: 6 }} />
              <Text style={{ color: isDark ? '#cbd5e1' : '#475569', fontSize: 12, flex: 1 }} numberOfLines={1}>
                {activeTrip.pickupLocation}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                <Ionicons name="location" size={14} color="#f59e0b" style={{ marginRight: 6 }} />
                <Text style={{ color: isDark ? '#cbd5e1' : '#475569', fontSize: 12, flex: 1 }} numberOfLines={1}>
                  {activeTrip.dropoffLocation}
                </Text>
              </View>
              <Text style={{ color: '#10b981', fontSize: 14, fontWeight: '800' }}>
                ₦{Number(activeTrip.fare).toLocaleString()}
              </Text>
            </View>
          </View>

          {/* Trip Main Action Button */}
          {activeTrip.status === 'accepted' && (
            <TouchableOpacity
              onPress={handleDriverArrived}
              style={{
                backgroundColor: '#10b981',
                paddingVertical: 13,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 8,
              }}
            >
              <Text style={{ color: '#ffffff', fontSize: 15, fontWeight: '800' }}>
                📍 I HAVE ARRIVED AT PICKUP
              </Text>
            </TouchableOpacity>
          )}

          {activeTrip.status === 'arrived' && (
            <TouchableOpacity
              onPress={handleStartTrip}
              style={{
                backgroundColor: '#3b82f6',
                paddingVertical: 13,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 8,
              }}
            >
              <Text style={{ color: '#ffffff', fontSize: 15, fontWeight: '800' }}>
                🚀 START TRIP TO DESTINATION
              </Text>
            </TouchableOpacity>
          )}

          {activeTrip.status === 'in_progress' && (
            <TouchableOpacity
              onPress={handleCompleteTrip}
              style={{
                backgroundColor: '#059669',
                paddingVertical: 13,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 8,
              }}
            >
              <Text style={{ color: '#ffffff', fontSize: 15, fontWeight: '800' }}>
                🏁 COMPLETE TRIP (COLLECT ₦{Number(activeTrip.fare).toLocaleString()})
              </Text>
            </TouchableOpacity>
          )}

          {/* Secondary Actions: External Map & Cancel */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
            <TouchableOpacity
              onPress={handleOpenExternalNavigation}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 6,
                paddingHorizontal: 10,
                borderRadius: 8,
                backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
              }}
            >
              <Ionicons name="navigate-outline" size={14} color={isDark ? '#94a3b8' : '#64748b'} style={{ marginRight: 4 }} />
              <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: '600' }}>
                Open in External Maps
              </Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleCancelTrip} style={{ paddingVertical: 6, paddingHorizontal: 10 }}>
              <Text style={{ color: '#ef4444', fontSize: 11, fontWeight: '700' }}>
                Cancel Trip
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 4. DISPATCH OVERLAY CARD: Tailored Ride Offer (with car) or Chauffeur Job Offer (without car) */}
      {isOnline && activeRequest && (
        <View style={styles.dispatchOverlay}>
          <View 
            style={[
              styles.dispatchCard,
              !isDark && {
                backgroundColor: '#ffffff',
                borderColor: '#059669',
                shadowColor: '#059669',
              }
            ]}
          >
            {/* Top Amber Traffic-Signal Countdown Progress Line */}
            <View style={styles.dispatchCountdownTrack}>
              <View 
                style={[
                  styles.dispatchCountdownFill,
                  { 
                    backgroundColor: countdownSeconds <= 4 ? '#ef4444' : '#fbbf24',
                    width: `${(countdownSeconds / 15) * 100}%`
                  }
                ]} 
              />
            </View>

            {/* Header: Fleet Tier / Job Title & Financial Focus */}
            <View style={styles.dispatchHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                <View 
                  style={[
                    styles.dispatchIconBox,
                    !isDark ? {
                      backgroundColor: 'rgba(251, 191, 36, 0.15)',
                      borderColor: 'rgba(245, 158, 11, 0.4)'
                    } : {
                      backgroundColor: isDark ? 'rgba(0, 229, 136, 0.12)' : 'rgba(5, 150, 105, 0.08)',
                      borderColor: isDark ? 'rgba(0, 229, 136, 0.35)' : 'rgba(5, 150, 105, 0.25)'
                    }
                  ]}
                >
                  <Ionicons 
                    name={activeRequest.type === 'job' ? "briefcase" : "car-sport"} 
                    size={18} 
                    color={isDark ? "#00e588" : "#059669"} 
                  />
                </View>
                <View className="flex-1">
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Text style={[styles.dispatchTitle, !isDark && { color: '#0f172a' }]} numberOfLines={1}>
                      {activeRequest.type === 'job' ? activeRequest.title : activeRequest.title}
                    </Text>
                    <View 
                      style={[
                        styles.tierTag,
                        {
                          backgroundColor: isDark ? 'rgba(0, 229, 136, 0.12)' : 'rgba(5, 150, 105, 0.08)',
                          borderColor: isDark ? 'rgba(0, 229, 136, 0.35)' : 'rgba(5, 150, 105, 0.25)'
                        }
                      ]}
                    >
                      <Text style={[styles.tierTagText, { color: isDark ? '#00e588' : '#059669' }]}>
                        {activeRequest.tier}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.dispatchPassenger, !isDark && { color: '#64748b' }]} numberOfLines={1}>
                    {activeRequest.type === 'job' 
                      ? `Hirer: ${activeRequest.employer} • ★ ${activeRequest.rating}`
                      : `Client: ${activeRequest.passenger} • ★ ${activeRequest.rating}`}
                  </Text>
                </View>
              </View>

              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.dispatchFare, !isDark && { color: '#047857' }]}>
                  ₦{(activeRequest.type === 'job' ? activeRequest.offeredSalary : activeRequest.estFare).toLocaleString()}
                </Text>
                <View style={styles.cashBadge}>
                  <Ionicons name="cash-outline" size={11} color={isDark ? "#10b981" : "#059669"} style={{ marginRight: 3 }} />
                  <Text style={[styles.dispatchPayment, !isDark && { color: '#059669' }]}>
                    {activeRequest.type === 'job' ? 'Monthly Salary' : 'Direct to Partner'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Details Box: Route Waypoints (For Ride) OR Contract Specs (For Job) */}
            {activeRequest.type === 'job' ? (
              <View 
                style={[
                  styles.waypointsBox,
                  !isDark && { backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }
                ]}
              >
                <View style={styles.waypointRow}>
                  <View style={styles.waypointMarkerPickup}>
                    <Ionicons name="location" size={14} color={isDark ? "#00e588" : "#059669"} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.waypointLabel, !isDark && { color: '#64748b' }]}>LOCATION / DEPLOYMENT</Text>
                    <Text style={[styles.waypointAddress, !isDark && { color: '#0f172a' }]}>
                      {activeRequest.location}
                    </Text>
                  </View>
                </View>

                <View style={[styles.waypointConnectorLine, !isDark && { backgroundColor: '#cbd5e1' }]} />

                <View style={styles.waypointRow}>
                  <View style={styles.waypointMarkerDropoff}>
                    <Ionicons name="calendar-outline" size={14} color={isDark ? "#00e588" : "#059669"} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.waypointLabel, !isDark && { color: '#64748b' }]}>WORKING SCHEDULE & VEHICLE</Text>
                    <Text style={[styles.waypointAddress, !isDark && { color: '#0f172a' }]}>
                      {activeRequest.dutySchedule} • {activeRequest.vehicleProvided}
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View 
                style={[
                  styles.waypointsBox,
                  !isDark && { backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }
                ]}
              >
                <View style={styles.waypointRow}>
                  <View style={styles.waypointMarkerPickup}>
                    <Ionicons name="radio-button-on" size={14} color={isDark ? "#00e588" : "#059669"} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[styles.waypointLabel, !isDark && { color: '#64748b' }]}>PICKUP LOCATION</Text>
                      <Text style={[styles.waypointEta, !isDark && { color: '#059669' }]}>
                        {activeRequest.pickupEtaMins} mins away ({activeRequest.pickupDistanceKm} km)
                      </Text>
                    </View>
                    <Text style={[styles.waypointAddress, !isDark && { color: '#0f172a' }]} numberOfLines={1}>
                      {activeRequest.pickup}
                    </Text>
                  </View>
                </View>

                <View style={[styles.waypointConnectorLine, !isDark && { backgroundColor: '#cbd5e1' }]} />

                <View style={styles.waypointRow}>
                  <View style={styles.waypointMarkerDropoff}>
                    <Ionicons name="location" size={14} color={isDark ? "#00e588" : "#059669"} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[styles.waypointLabel, !isDark && { color: '#64748b' }]}>FINAL DESTINATION</Text>
                      <Text style={[styles.waypointDistance, { color: isDark ? '#00e588' : '#059669' }]}>
                        {activeRequest.distanceKm} km trip
                      </Text>
                    </View>
                    <Text style={[styles.waypointAddress, !isDark && { color: '#0f172a' }]} numberOfLines={1}>
                      {activeRequest.dropoff}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* RIDER CABIN STANDARDS & ADHERENCE REQUIREMENTS */}
            {activeRequest.standards && activeRequest.standards.length > 0 && (
              <View 
                style={{
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
                  borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#bbf7d0',
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 10,
                  marginTop: 10,
                  marginBottom: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                  <Ionicons name="sparkles" size={14} color="#10b981" style={{ marginRight: 6 }} />
                  <Text style={{ color: isDark ? '#34d399' : '#059669', fontSize: 11, fontWeight: 'bold', letterSpacing: 0.5 }}>
                    RIDER CABIN STANDARDS (ADHERENCE REQUIRED)
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  {activeRequest.standards.map((std, sIdx) => (
                    <View 
                      key={sIdx}
                      style={{
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.8)' : '#ffffff',
                        borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#86efac',
                        borderWidth: 1,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 8,
                      }}
                    >
                      <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontSize: 11, fontWeight: '700' }}>
                        {std}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={{ color: isDark ? '#94a3b8' : '#475569', fontSize: 10, fontStyle: 'italic' }}>
                  ✓ By accepting this dispatch, you pledge to fulfill these cabin comfort standards.
                </Text>
              </View>
            )}

            {/* Quick Intelligence Badges aligned with Boost, Subscription & Fleet */}
            <View style={styles.tripPerksRow}>
              {activeRequest.boostLabel && (
                <View 
                  style={[
                    styles.tripPerkPill,
                    { backgroundColor: isDark ? 'rgba(0, 229, 136, 0.12)' : 'rgba(5, 150, 105, 0.08)', borderColor: isDark ? '#00e588' : '#059669' }
                  ]}
                >
                  <Ionicons name="flash" size={12} color={isDark ? "#00e588" : "#059669"} style={{ marginRight: 4 }} />
                  <Text style={[styles.tripPerkText, { color: isDark ? '#00e588' : '#059669', fontWeight: 'normal' }]}>
                    {activeRequest.boostLabel}
                  </Text>
                </View>
              )}
              {activeRequest.perks.map((perk, pIdx) => (
                <View 
                  key={pIdx}
                  style={[
                    styles.tripPerkPill,
                    !isDark && { backgroundColor: '#f1f5f9', borderColor: '#e2e8f0' }
                  ]}
                >
                  <Ionicons name="shield-checkmark" size={12} color={isDark ? "#10b981" : "#059669"} style={{ marginRight: 4 }} />
                  <Text style={[styles.tripPerkText, !isDark && { color: '#334155' }]}>
                    {perk}
                  </Text>
                </View>
              ))}
            </View>

            {/* Actions: Live Countdown Reject & Glowing Emerald Accept */}
            <View style={styles.dispatchActions}>
              <TouchableOpacity 
                onPress={handleDeclineRequest} 
                style={[
                  styles.declineBtn,
                  !isDark && { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }
                ]} 
                activeOpacity={0.8}
              >
                <Text style={[styles.declineBtnText, { color: '#ef4444' }]}>
                  Reject ({countdownSeconds}s)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity 
                onPress={handleAcceptRequest} 
                style={[
                  styles.acceptBtn,
                  !isDark && { backgroundColor: '#059669' }
                ]} 
                activeOpacity={0.85}
              >
                <Ionicons name="checkmark-circle" size={18} color={isDark ? "#090d16" : "#ffffff"} style={{ marginRight: 6 }} />
                <Text style={[styles.acceptBtnText, !isDark && { color: '#ffffff' }]}>
                  {activeRequest.type === 'job' ? 'ACCEPT & APPLY' : 'ACCEPT & DRIVE'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* 5. FLOATING OGA RADIO WALKIE-TALKIE BUTTON - REDUCED COMPACT SIZE WITH SINGLE-TAP MUTE & DOUBLE-TAP CONSOLE */}
      <View style={[styles.ogaRadioAnchor, { bottom: Math.max(insets.bottom + 16, 20) }]}>
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleWalkieTap}
            onLongPress={handleHoldStart}
            onPressOut={handleHoldEnd}
            delayLongPress={160}
            style={{ alignItems: 'center', justifyContent: 'center' }}
          >
            {/* Outer Compact Ring */}
            <View 
              style={[
                styles.radioOuterRing,
                isTalking 
                  ? styles.radioTalking 
                  : floorStatus === 'busy'
                    ? { borderColor: '#f59e0b', shadowColor: '#f59e0b' }
                    : isMuted 
                      ? styles.radioMuted 
                      : styles.radioActiveGlow
              ]}
            >
              {/* Indicator Dot */}
              <View style={[
                styles.radioRedDot, 
                { backgroundColor: isTalking ? '#dc2626' : floorStatus === 'busy' ? '#f59e0b' : isMuted ? '#64748b' : '#00e588' }
              ]} />

              {/* Inner Solid Disc */}
              <View 
                style={[
                  styles.radioInnerDisc,
                  { 
                    backgroundColor: isTalking 
                      ? '#dc2626' 
                      : floorStatus === 'busy'
                        ? '#d97706'
                        : isMuted 
                          ? '#1e293b' 
                          : '#00e588' 
                  }
                ]}
              >
                <Ionicons 
                  name={isMuted ? "mic-off" : isTalking ? "radio" : floorStatus === 'busy' ? "volume-high" : "mic"} 
                  size={19} 
                  color={isMuted ? "#94a3b8" : isTalking || floorStatus === 'busy' ? "#ffffff" : "#02241b"} 
                />
              </View>
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* Dynamic Compact Channel / Mute Subtitle */}
        {activeSpeaker ? (
          <TouchableOpacity 
            onPress={() => setRadioModalVisible(true)} 
            style={[
              styles.speakerPill,
              floorStatus === 'busy' && { backgroundColor: 'rgba(245, 158, 11, 0.95)', borderColor: '#f59e0b' }
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.speakerDot, floorStatus === 'busy' && { backgroundColor: '#ffffff' }]} />
              <Text style={styles.speakerName} numberOfLines={1}>
                {isTalking ? `TRANSMITTING` : `${activeSpeaker.name}`}
              </Text>
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={() => setRadioModalVisible(true)} activeOpacity={0.8}>
            <View style={styles.compactStatusPill}>
              <View style={[styles.miniDot, { backgroundColor: isMuted ? '#64748b' : '#00e588' }]} />
              <Text 
                style={[
                  styles.ogaRadioLabel,
                  { color: isMuted ? '#94a3b8' : '#00e588' }
                ]}
              >
                {isMuted ? 'MUTED • TAP' : `${activeChannelInfo.code || activeChannelInfo.frequency}`}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      </View>

            {/* 6. FULL OGA WALKIE-TALKIE TACTICAL CONSOLE MODAL */}
            <Modal
              visible={radioModalVisible}
              animationType="slide"
              transparent={true}
              onRequestClose={() => setRadioModalVisible(false)}
            >
              <View
                style={{
                  paddingBottom: Platform.OS === 'android' ? Math.max(insets.bottom, 48) + 16 : Math.max(insets.bottom, 16) + 8,
                }}
                className="flex-1 justify-end bg-black/80 px-3"
              >
                <View 
                  style={{ 
                    backgroundColor: isDark ? '#0f172a' : '#ffffff', 
                    borderColor: isDark ? '#1e293b' : '#e2e8f0', 
                    borderWidth: 1,
                    maxHeight: '85%'
                  }}
                  className="rounded-3xl p-6 shadow-2xl"
                >
                  {/* Modal Header */}
                  <View className="flex-row justify-between items-center mb-3">
                    <View className="flex-row items-center flex-1 mr-2">
                      <View className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 items-center justify-center mr-3">
                        <Ionicons name="radio" size={22} color="#00e588" />
                      </View>
                      <View>
                        <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontWeight: 'normal', fontSize: 18 }}>
                          Oga Walkie-Talkie Console
                        </Text>
                        <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: 'normal' }}>
                          Two-Way Driver Voice Comms • Push-To-Talk (PTT)
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={() => setRadioModalVisible(false)}>
                      <Ionicons name="close-circle" size={26} color={isDark ? '#94a3b8' : '#64748b'} />
                    </TouchableOpacity>
                  </View>

                  {/* Channel Frequency Selector (Tabs) */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
                    {radioChannels.map(ch => (
                      <TouchableOpacity
                        key={ch.id}
                        onPress={() => setSelectedChannel(ch.id)}
                        style={{
                          backgroundColor: selectedChannel === ch.id 
                            ? (isDark ? 'rgba(0, 229, 136, 0.15)' : '#ecfdf5')
                            : (isDark ? '#1e293b' : '#f1f5f9'),
                          borderColor: selectedChannel === ch.id ? '#00e588' : (isDark ? '#334155' : '#cbd5e1'),
                          borderWidth: 1,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 14,
                          marginRight: 8
                        }}
                      >
                        <Text 
                          style={{ 
                            color: selectedChannel === ch.id ? '#00e588' : (isDark ? '#94a3b8' : '#64748b'), 
                            fontSize: 12, 
                            fontWeight: 'normal' 
                          }}
                        >
                          {ch.code || ch.frequency}
                        </Text>
                        <Text 
                          style={{ 
                            color: selectedChannel === ch.id ? (isDark ? '#ffffff' : '#0f172a') : (isDark ? '#64748b' : '#94a3b8'), 
                            fontSize: 10, 
                            fontWeight: 'normal' 
                          }}
                        >
                          {ch.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  {/* Active Channel Stats & Floor HUD */}
                  <View 
                    style={{ 
                      backgroundColor: isDark ? '#090d16' : '#f8fafc',
                      borderColor: isDark ? '#1e293b' : '#e2e8f0',
                      borderWidth: 1,
                      borderRadius: 20,
                      padding: 14,
                      marginBottom: 16
                    }}
                  >
                    <View className="flex-row items-center justify-between mb-2">
                      <View className="flex-row items-center">
                        <Ionicons name="radio" size={14} color="#00e588" style={{ marginRight: 6 }} />
                        <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontWeight: 'normal', fontSize: 13 }}>
                          {activeChannelInfo.name} ({activeChannelInfo.code || activeChannelInfo.frequency})
                        </Text>
                      </View>
                      <View className="flex-row items-center">
                        <View className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5" />
                        <Text style={{ color: '#00e588', fontSize: 11, fontWeight: 'normal' }}>
                          {activeChannelInfo.driversOnNet || activeChannelInfo.listeners} Drivers On Channel
                        </Text>
                      </View>
                    </View>

                    {/* Coverage Area */}
                    <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: 'normal', marginBottom: 10 }}>
                      Sector Coverage: {activeChannelInfo.coverage}
                    </Text>

                    {/* Channel Floor Status Banner */}
                    <View 
                      style={{
                        backgroundColor: isTalking 
                          ? 'rgba(220, 38, 38, 0.15)'
                          : floorStatus === 'busy'
                            ? 'rgba(245, 158, 11, 0.15)'
                            : 'rgba(0, 229, 136, 0.12)',
                        borderColor: isTalking ? '#dc2626' : floorStatus === 'busy' ? '#f59e0b' : '#00e588',
                        borderWidth: 1,
                        padding: 10,
                        borderRadius: 14,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <View className="flex-row items-center flex-1 mr-2">
                        <Ionicons 
                          name={isTalking ? "mic" : floorStatus === 'busy' ? "lock-closed" : "radio-outline"} 
                          size={18} 
                          color={isTalking ? '#dc2626' : floorStatus === 'busy' ? '#f59e0b' : '#00e588'} 
                          style={{ marginRight: 8 }} 
                        />
                        <View className="flex-1">
                          <Text 
                            style={{ 
                              color: isTalking ? '#ef4444' : floorStatus === 'busy' ? '#f59e0b' : '#00e588', 
                              fontSize: 12, 
                              fontWeight: 'normal' 
                            }}
                          >
                            {isTalking 
                              ? `LIVE MIC TRANSMITTING (${15 - talkDuration}s remaining)` 
                              : floorStatus === 'busy'
                                ? `CHANNEL BUSY: ${activeSpeaker?.name || 'Partner'} on air`
                                : 'CHANNEL IDLE & OPEN'}
                          </Text>
                          <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 'normal' }}>
                            {isTalking 
                              ? 'Your voice is broadcasting to all partners in this sector'
                              : floorStatus === 'busy'
                                ? 'Two drivers cannot speak at the same time. Floor locked.'
                                : 'Airwaves clear. Hold PTT button below to speak.'}
                          </Text>
                        </View>
                      </View>

                      {/* Animated Audio Bars */}
                      <View className="flex-row items-end space-x-1" style={{ height: 30 }}>
                        <Animated.View style={{ width: 4, height: waveAnim1, backgroundColor: isTalking ? '#dc2626' : floorStatus === 'busy' ? '#f59e0b' : '#00e588', borderRadius: 2 }} />
                        <Animated.View style={{ width: 4, height: waveAnim2, backgroundColor: isTalking ? '#dc2626' : floorStatus === 'busy' ? '#f59e0b' : '#00e588', borderRadius: 2 }} />
                        <Animated.View style={{ width: 4, height: waveAnim3, backgroundColor: isTalking ? '#dc2626' : floorStatus === 'busy' ? '#f59e0b' : '#00e588', borderRadius: 2 }} />
                        <Animated.View style={{ width: 4, height: waveAnim4, backgroundColor: isTalking ? '#dc2626' : floorStatus === 'busy' ? '#f59e0b' : '#00e588', borderRadius: 2 }} />
                      </View>
                    </View>
                  </View>

                  {/* Big Circular Push-To-Talk (PTT) Button with Strict Collision Lock */}
                  <View className="items-center my-3">
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPressIn={handleHoldStart}
                      onPressOut={handleHoldEnd}
                      style={{
                        width: 140,
                        height: 140,
                        borderRadius: 70,
                        backgroundColor: isTalking 
                          ? '#dc2626' 
                          : floorStatus === 'busy'
                            ? '#78350f'
                            : '#00e588',
                        borderColor: isTalking 
                          ? '#f87171' 
                          : floorStatus === 'busy'
                            ? '#f59e0b'
                            : 'rgba(0, 229, 136, 0.4)',
                        borderWidth: 6,
                        alignItems: 'center',
                        justifyContent: 'center',
                        shadowColor: isTalking ? '#dc2626' : '#00e588',
                        shadowOpacity: 0.6,
                        shadowRadius: 18,
                        elevation: 10
                      }}
                    >
                      <Ionicons 
                        name={isTalking ? "mic" : floorStatus === 'busy' ? "lock-closed" : "mic-outline"} 
                        size={48} 
                        color={isTalking || floorStatus === 'busy' ? '#ffffff' : '#02241b'} 
                      />
                      <Text 
                        style={{ 
                          color: isTalking || floorStatus === 'busy' ? '#ffffff' : '#02241b', 
                          fontSize: 11, 
                          fontWeight: 'normal',
                          marginTop: 4,
                          textAlign: 'center'
                        }}
                      >
                        {isTalking 
                          ? `TRANSMITTING\n${15 - talkDuration}s` 
                          : floorStatus === 'busy'
                            ? 'CHANNEL BUSY\nFLOOR LOCKED'
                            : 'PRESS & HOLD\nTO TALK'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Collision & Safety Protocol Notice */}
                  <View className="items-center mb-4">
                    <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: 'normal', textAlign: 'center' }}>
                      ⚡ Strict Half-Duplex Arbitration: Only 1 driver can talk at a time to prevent audio collision. 15s max per burst. Say 'Over' when releasing.
                    </Text>
                  </View>

                  {/* Recent Road Traffic Chatter Feed */}
                  <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontSize: 13, fontWeight: 'normal', marginBottom: 8 }}>
                    Recent Voice Transmissions ({activeChannelInfo.name})
                  </Text>
                  <ScrollView style={{ maxHeight: 130 }} showsVerticalScrollIndicator={false}>
                    {recentChatter.length === 0 ? (
                      <View className="py-4 items-center justify-center">
                        <Text style={{ color: isDark ? '#64748b' : '#94a3b8', fontSize: 11 }}>
                          No recent voice bursts on this channel yet. Hold PTT to transmit.
                        </Text>
                      </View>
                    ) : (
                      recentChatter.map((chat, idx) => (
                        <View 
                          key={chat.id || idx} 
                          style={{
                            backgroundColor: isDark ? '#090d16' : '#f8fafc',
                            borderColor: playingMessageId === chat.id ? '#00e588' : (isDark ? '#1e293b' : '#e2e8f0'),
                            borderWidth: 1,
                            padding: 10,
                            borderRadius: 14,
                            marginBottom: 8
                          }}
                        >
                          <View className="flex-row items-center justify-between mb-1.5">
                            <View className="flex-row items-center flex-1 mr-2">
                              <Ionicons name="radio" size={13} color="#00e588" style={{ marginRight: 5 }} />
                              <Text style={{ color: '#00e588', fontSize: 11, fontWeight: 'bold' }} numberOfLines={1}>
                                {chat.driver} {chat.driver_vehicle ? `(${chat.driver_vehicle})` : ''} • <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontWeight: 'normal' }}>{chat.location}</Text>
                              </Text>
                            </View>
                            <Text style={{ color: isDark ? '#64748b' : '#94a3b8', fontSize: 10 }}>
                              {chat.time_ago}
                            </Text>
                          </View>

                          <View className="flex-row items-center justify-between">
                            <Text style={{ color: isDark ? '#cbd5e1' : '#334155', fontSize: 11, flex: 1, marginRight: 8 }}>
                              {chat.message || 'Voice burst transmission'}
                            </Text>
                            {chat.audio_url && (
                              <TouchableOpacity
                                onPress={() => handlePlayAudio(chat)}
                                style={{
                                  backgroundColor: playingMessageId === chat.id ? '#00e588' : 'rgba(0, 229, 136, 0.15)',
                                  borderColor: '#00e588',
                                  borderWidth: 1,
                                  borderRadius: 12,
                                  paddingHorizontal: 8,
                                  paddingVertical: 4,
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                <Ionicons 
                                  name={playingMessageId === chat.id ? "stop" : "play"} 
                                  size={12} 
                                  color={playingMessageId === chat.id ? '#02241b' : '#00e588'} 
                                  style={{ marginRight: 4 }} 
                                />
                                <Text style={{ color: playingMessageId === chat.id ? '#02241b' : '#00e588', fontSize: 10, fontWeight: 'bold' }}>
                                  {playingMessageId === chat.id ? 'Playing' : (chat.duration_text || 'Listen')}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      ))
                    )}
                  </ScrollView>
                </View>
              </View>
            </Modal>
      {/* MODAL: MY DESTINATION CORRIDOR */}
      <Modal
        visible={destinationModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setDestinationModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end', paddingBottom: Math.max(insets.bottom, 20) + 10 }}>
          <View 
            style={{
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              padding: 24,
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
              borderWidth: 1,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: -3 },
              shadowOpacity: 0.25,
              shadowRadius: 8,
              elevation: 10
            }}
          >
            {/* Header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View 
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: isDark ? 'rgba(0, 229, 136, 0.15)' : 'rgba(5, 150, 105, 0.1)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 10
                  }}
                >
                  <Ionicons name="navigate-circle" size={22} color={isDark ? "#00e588" : "#059669"} />
                </View>
                <View>
                  <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontSize: 17, fontWeight: '800' }}>
                    My Destination
                  </Text>
                  <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: '500' }}>
                    Match only trips heading your direction
                  </Text>
                </View>
              </View>
              <TouchableOpacity 
                onPress={() => setDestinationModalVisible(false)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Ionicons name="close" size={18} color={isDark ? '#94a3b8' : '#64748b'} />
              </TouchableOpacity>
            </View>

            {/* Status indicator */}
            <View 
              style={{
                backgroundColor: destinationActive 
                  ? (isDark ? 'rgba(0, 229, 136, 0.12)' : 'rgba(5, 150, 105, 0.08)')
                  : (isDark ? '#1e293b' : '#f8fafc'),
                borderColor: destinationActive ? (isDark ? '#00e588' : '#059669') : (isDark ? '#334155' : '#cbd5e1'),
                borderWidth: 1,
                borderRadius: 14,
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 16
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
                <View 
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: destinationActive ? '#10b981' : '#94a3b8',
                    marginRight: 8
                  }} 
                />
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a', fontSize: 13, fontWeight: '700' }}>
                  {destinationActive ? 'Destination Filter Active' : 'Filter Disabled (Normal Dispatch)'}
                </Text>
              </View>
              {destinationActive && (
                <TouchableOpacity 
                  onPress={handleClearDestination}
                  style={{
                    backgroundColor: '#ef4444',
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8
                  }}
                >
                  <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '700' }}>Turn Off</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Destination Address Input */}
            <Text style={{ color: isDark ? '#cbd5e1' : '#475569', fontSize: 12, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase' }}>
              Destination Area / Landmark
            </Text>
            <View 
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                borderColor: isDark ? '#334155' : '#cbd5e1',
                borderWidth: 1,
                borderRadius: 14,
                paddingHorizontal: 12,
                marginBottom: 14
              }}
            >
              <Ionicons name="location-outline" size={18} color={isDark ? '#00e588' : '#059669'} style={{ marginRight: 8 }} />
              <TextInput 
                value={inputDestination}
                onChangeText={setInputDestination}
                placeholder="e.g. Ikeja, Lagos Mainland, Airport"
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                style={{
                  flex: 1,
                  color: isDark ? '#ffffff' : '#0f172a',
                  fontSize: 14,
                  paddingVertical: 12,
                  fontWeight: '600'
                }}
              />
              {!!inputDestination && (
                <TouchableOpacity onPress={() => setInputDestination('')}>
                  <Ionicons name="close-circle" size={16} color={isDark ? '#64748b' : '#94a3b8'} />
                </TouchableOpacity>
              )}
            </View>

            {/* Quick Corridors — from this driver's own location history */}
            {corridorPresets.length > 0 && (
              <>
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 11, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase' }}>
                  Your Frequent Destinations
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}>
                  {corridorPresets.map((p) => (
                    <TouchableOpacity
                      key={p.address}
                      onPress={() => setInputDestination(p.address)}
                      style={{
                        backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                        borderColor: inputDestination === p.address ? (isDark ? '#00e588' : '#059669') : (isDark ? '#334155' : '#e2e8f0'),
                        borderWidth: 1,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 10
                      }}
                    >
                      <Text style={{ color: isDark ? '#e2e8f0' : '#334155', fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
                        📍 {p.address}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {/* Action Buttons */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity 
                onPress={() => handleToggleDestination(true)}
                style={{
                  flex: 1,
                  backgroundColor: isDark ? '#00e588' : '#059669',
                  paddingVertical: 14,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  shadowColor: '#00e588',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.3,
                  shadowRadius: 4,
                  elevation: 3
                }}
              >
                <Text style={{ color: isDark ? '#090d16' : '#ffffff', fontSize: 14, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Set & Activate Destination
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {driverEligibility && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <QualificationProgressCard
            partnerStage={driverEligibility.partner_stage}
            blockingReasons={driverEligibility.blocking_reasons || []}
            loading={eligibilityLoading}
            error={eligibilityError}
            onRetry={loadDriverEligibility}
            onCompleteNextRequirement={() => navigation.navigate('DriverApplicationReview')}
          />
        </View>
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
    position: 'relative',
  },
  webMapContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.6,
  },
  gridLine: {
    width: '200%',
    height: '200%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    position: 'absolute',
    top: '-50%',
    left: '-50%',
  },
  gridLineHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: '#cbd5e1',
  },
  gridLineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: '#cbd5e1',
  },
  markerContainer: {
    alignItems: 'center',
    zIndex: 10,
  },
  markerOuterPulse: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
    borderWidth: 2,
    borderColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerInnerDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerCallout: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 6,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 5,
  },
  markerCalloutText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  floatingOnlineContainer: {
    position: 'absolute',
    left: 16,
    zIndex: 50,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 16,
    padding: 3,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 10,
  },
  autoChannelToast: {
    position: 'absolute',
    left: 16,
    zIndex: 49,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: '#00e588',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: 240,
  },
  autoChannelToastText: {
    color: '#00e588',
    fontSize: 9.5,
    fontWeight: '600',
  },
  onlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  onlineBtnActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  onlineBtnInactive: {
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderColor: 'rgba(244, 63, 94, 0.4)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusText: {
    fontSize: 10,
    fontWeight: 'normal',
    letterSpacing: 0.8,
  },
  mapToolsContainer: {
    position: 'absolute',
    top: 75,
    right: 14,
    zIndex: 40,
  },
  mapToolBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  dispatchOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 100,
    zIndex: 60,
  },
  dispatchCard: {
    backgroundColor: '#0c1424',
    borderWidth: 1.5,
    borderColor: 'rgba(0, 229, 136, 0.5)',
    borderRadius: 24,
    padding: 16,
    paddingTop: 14,
    shadowColor: '#00e588',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 25,
    overflow: 'hidden',
    position: 'relative',
    ...(Platform.OS === 'web' ? {
      boxShadow: '0px 10px 40px rgba(0, 0, 0, 0.8), 0px 0px 25px rgba(0, 229, 136, 0.25)',
    } : {}),
  },
  dispatchCountdownTrack: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  dispatchCountdownFill: {
    width: '75%',
    height: '100%',
    backgroundColor: '#00e588',
  },
  dispatchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 4,
    marginBottom: 12,
  },
  dispatchIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 229, 136, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 136, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  dispatchTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'normal',
    letterSpacing: 0.3,
    marginRight: 8,
  },
  tierTag: {
    backgroundColor: 'rgba(0, 229, 136, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 136, 0.35)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tierTagText: {
    color: '#00e588',
    fontSize: 8.5,
    fontWeight: 'normal',
    letterSpacing: 0.8,
  },
  dispatchPassenger: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
    fontWeight: 'normal',
  },
  dispatchFare: {
    color: '#00e588',
    fontSize: 22,
    fontWeight: 'normal',
    letterSpacing: 0.5,
  },
  cashBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 2,
  },
  dispatchPayment: {
    color: '#10b981',
    fontSize: 9.5,
    fontWeight: 'normal',
  },
  waypointsBox: {
    backgroundColor: '#070c17',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
  waypointRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  waypointMarkerPickup: {
    width: 22,
    alignItems: 'center',
    marginRight: 8,
  },
  waypointMarkerDropoff: {
    width: 22,
    alignItems: 'center',
    marginRight: 8,
  },
  waypointConnectorLine: {
    width: 1,
    height: 12,
    backgroundColor: '#334155',
    marginLeft: 11,
    marginVertical: 1,
  },
  waypointLabel: {
    color: '#64748b',
    fontSize: 8.5,
    fontWeight: 'normal',
    letterSpacing: 0.6,
  },
  waypointEta: {
    color: '#00e588',
    fontSize: 9,
    fontWeight: 'normal',
  },
  waypointDistance: {
    color: '#38bdf8',
    fontSize: 9,
    fontWeight: 'normal',
  },
  waypointAddress: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'normal',
    marginTop: 1,
  },
  tripPerksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  tripPerkPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingVertical: 5,
    marginHorizontal: 2,
  },
  tripPerkText: {
    color: '#cbd5e1',
    fontSize: 9.5,
    fontWeight: 'normal',
  },
  dispatchActions: {
    flexDirection: 'row',
  },
  declineBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#162033',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  declineBtnText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: 'normal',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  acceptBtn: {
    flex: 2,
    flexDirection: 'row',
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#00e588',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#00e588',
    shadowOpacity: 0.5,
    shadowRadius: 15,
    ...(Platform.OS === 'web' ? {
      boxShadow: '0px 0px 20px rgba(0, 229, 136, 0.6)',
    } : {}),
  },
  acceptBtnText: {
    color: '#090d16',
    fontSize: 12,
    fontWeight: 'normal',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  ogaRadioAnchor: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 35,
  },
  radioOuterRing: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 2,
  },
  radioTalking: {
    backgroundColor: '#450a0a',
    borderColor: '#ef4444',
  },
  radioMuted: {
    backgroundColor: '#0f172a',
    borderColor: '#475569',
  },
  radioActiveGlow: {
    backgroundColor: '#03231b',
    borderColor: '#00e588',
    ...(Platform.OS === 'web' ? {
      boxShadow: '0px 0px 18px rgba(0, 229, 136, 0.6)',
    } : {}),
  },
  radioRedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ef4444',
    position: 'absolute',
    top: 3,
    right: 3,
    borderWidth: 1,
    borderColor: '#090d16',
    zIndex: 10,
  },
  radioInnerDisc: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 3,
  },
  miniDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginRight: 4,
  },
  speakerPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderWidth: 1,
    borderColor: '#00e588',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 4,
    alignItems: 'center',
    maxWidth: 140,
  },
  speakerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00e588',
    marginRight: 4,
  },
  speakerName: {
    color: '#00e588',
    fontWeight: 'normal',
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  speakerLocation: {
    color: '#cbd5e1',
    fontSize: 8,
    fontWeight: 'normal',
    textAlign: 'center',
  },
  floatingRadarPill: {
    position: 'absolute',
    left: 125,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 22,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 998,
  },
  floatingRadarText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '700',
  },
  selectedActivityCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: '#0f172a',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#1e293b',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
    zIndex: 999,
  },
  activityHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  activityBadgePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  activityBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  activityCloseBtn: {
    padding: 4,
  },
  activityTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 10,
  },
  activityMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  activityMetaCol: {
    flex: 1,
  },
  activityMetaLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  activityMetaValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#10b981',
    marginTop: 2,
  },
  activityLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  activityLocationText: {
    fontSize: 12,
    color: '#cbd5e1',
    flex: 1,
  },
  activityActionRow: {
    flexDirection: 'row',
  },
  activityAcceptBtn: {
    flex: 1,
    backgroundColor: '#008751',
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityAcceptBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  ogaRadioLabel: {
    fontWeight: '700',
    fontSize: 8.5,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginTop: 5,
    ...(Platform.OS === 'web' ? {
      textShadow: '0 0 8px rgba(0, 229, 136, 0.7)',
    } : {}),
  },
});
