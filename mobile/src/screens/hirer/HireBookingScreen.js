import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Alert,
  Modal,
  Animated,
  Dimensions,
  PanResponder,
  ActivityIndicator,
  BackHandler
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api, { bookingService, extractArray } from '../../api/api';
import { useTheme } from '../../context/ThemeContext';
import { useCountry } from '../../context/CountryContext';
import loyaltyService from '../../services/loyaltyService';
import { isGoogleMapsConfigured } from '../../utils/maps';
import * as Location from 'expo-location';
import OpenStreetMap from '../../components/OpenStreetMap';
import * as SecureStore from 'expo-secure-store';
import MapLocationPickerModal from '../../components/MapLocationPickerModal';

let MapView, Marker, PROVIDER_GOOGLE;
let DateTimePicker;
if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default;
    Marker = Maps.Marker;
    PROVIDER_GOOGLE = Maps.PROVIDER_GOOGLE;
    DateTimePicker = require('@react-native-community/datetimepicker').default;
  } catch (e) {
    console.log('Native maps/picker optional import warning:', e);
  }
}

const WHITE_GOOGLE_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#f8fafc' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'on' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#64748b' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#f1f5f9' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#e8f5e9' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#e2e8f0' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#e0f2fe' }] },
];

export default function HireBookingScreen({ navigation }) {
  const { isDark, themeColors } = useTheme();
  const insets = useSafeAreaInsets();

  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [activeInput, setActiveInput] = useState(null);
  const [dropoffCoord, setDropoffCoord] = useState(null);
  const pickupInputRef = React.useRef(null);
  const dropoffInputRef = React.useRef(null);

  // Hire Mode: Driver only vs Driver + car
  const [hireType, setHireType] = useState('Driver only'); // 'Driver only' | 'Driver + car'
  const [engagement, setEngagement] = useState('Daily'); // 'Hourly' | 'Daily' | 'Weekly' | 'Monthly / Full-Time'
  const [hireDuration, setHireDuration] = useState(1);
  const [hireNotes, setHireNotes] = useState('');

  // Saved Places and Map Location Picker
  const [savedPlaces, setSavedPlaces] = useState(null);
  const [pickerVisible, setPickerVisible] = useState(false);


  const [pickerType, setPickerType] = useState('dropoff');

  useEffect(() => {
    (async () => {
      try {
        const str = Platform.OS === 'web' ? localStorage.getItem('saved_places') : await SecureStore.getItemAsync('saved_places');
        if (str) setSavedPlaces(JSON.parse(str));
      } catch (e) {}
    })();
  }, []);

  // Vehicle choices for "Driver + car": Economy, Comfort, Executive VIP (Centred layout)
  const [hireVehicleType, setHireVehicleType] = useState('Economy');

  // Schedule / Start Date
  const [scheduleType, setScheduleType] = useState('Now'); // 'Now' | 'Tomorrow' | 'Next Monday' | 'Custom'
  const [hireStartDate, setHireStartDate] = useState(new Date());
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);

  // Android hardware back button handler (safely placed after all state declarations)
  useEffect(() => {
    const onBack = () => {
      if (pickerVisible) {
        setPickerVisible(false);
        return true;
      }
      if (showDatePickerModal) {
        setShowDatePickerModal(false);
        return true;
      }
      if (showTripSummaryModal) {
        setShowTripSummaryModal(false);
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
  }, [pickerVisible, showDatePickerModal, showTripSummaryModal, navigation]);
  const [showNativePicker, setShowNativePicker] = useState(false);
  const [showScheduleMenu, setShowScheduleMenu] = useState(false);

  // Pricing
  const [hireSuggestedPrice, setHireSuggestedPrice] = useState(20000);
  const [hireOfferPrice, setHireOfferPrice] = useState(20000);
  const [hirePaymentMethod, setHirePaymentMethod] = useState('Cash');

  // Dynamic Country & Currency
  const { country, formatAmount } = useCountry();
  const currencySymbol = country?.symbol || '₦';
  const currencyCode = country?.currency || 'NGN';

  // OgaPoints Loyalty (0% Commission Model: Drivers receive 100% of hire fee, hirers earn points)
  const [userPoints, setUserPoints] = useState(0);
  const [usePointsDiscount, setUsePointsDiscount] = useState(false);
  const pointsDiscountValue = 2000; // ₦2,000 discount per 2,000 pts
  const [showMarketButton, setShowMarketButton] = useState(true);
  const pointsToEarn = Math.max(50, Math.round(hireOfferPrice / 150));

  useEffect(() => {
    loyaltyService.getPoints().then(setUserPoints).catch(() => {});
    api.get('/app-config').then(res => {
      if (res.data?.data && res.data.data.enable_hire_marketplace !== undefined) {
        setShowMarketButton(Boolean(res.data.data.enable_hire_marketplace));
      }
    }).catch(() => {});
  }, []);

  // Intermediate stops / itinerary (Stop & Continue)
  const [stops, setStops] = useState([]); // [{ id: string, address: string }]
  const [showTripSummaryModal, setShowTripSummaryModal] = useState(false);
  const [pickupCoord, setPickupCoord] = useState({ latitude: 9.1066, longitude: 7.4111 });

  // Add stop for multi-destination driver hire
  const addStop = () => {
    if (stops.length >= 4) {
      Alert.alert('Maximum Stops', 'You can add up to 4 itinerary stops for your driver booking.');
      return;
    }
    const newStopId = String(Date.now());
    setStops((prev) => [...prev, { id: newStopId, address: '' }]);
  };

  const removeStop = (id) => {
    setStops((prev) => prev.filter((s) => s.id !== id));
  };

  const updateStop = (id, text) => {
    setStops((prev) => prev.map((s) => (s.id === id ? { ...s, address: text } : s)));
  };

  // Map pick-up point selection
  const handleMapPress = (e) => {
    const coord = e?.nativeEvent?.coordinate || (e?.latitude ? e : null);
    if (coord && coord.latitude != null) {
      setPickupCoord(coord);
      setPickup(`Selected Pin (${Number(coord.latitude).toFixed(4)}, ${Number(coord.longitude).toFixed(4)})`);
    }
  };

  const [userLocation, setUserLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const mapRef = React.useRef(null);
  const [nearbyDrivers, setNearbyDrivers] = useState([]);

  // Fetch live verified chauffeurs around user coordinates (Strictly real data)
  React.useEffect(() => {
    let isMounted = true;
    const fetchChauffeurs = async () => {
      const lat = userLocation?.latitude || pickupCoord?.latitude;
      const lng = userLocation?.longitude || pickupCoord?.longitude;
      if (!lat || !lng) return;
      try {
        const res = await api.get('/marketplace/drivers', {
          params: { for_hire: 1, latitude: lat, longitude: lng, radius_km: 50 }
        });
        const list = extractArray(res);
        if (isMounted) {
          const valid = list
            .filter(d => (d.current_latitude || d.latitude) && (d.current_longitude || d.longitude))
            .map(d => ({
              id: d.id,
              name: d.user?.name || d.name || 'Professional Chauffeur',
              latitude: Number(d.current_latitude || d.latitude),
              longitude: Number(d.current_longitude || d.longitude),
              vehicle: d.vehicle_make ? `${d.vehicle_make} ${d.vehicle_model || ''}` : (d.vehicle_type || 'Chauffeur Vehicle'),
              badge: d.is_verified ? 'VIP' : 'PRO'
            }));
          setNearbyDrivers(valid);
        }
      } catch (e) {
        if (isMounted) setNearbyDrivers([]);
      }
    };
    fetchChauffeurs();
    return () => { isMounted = false; };
  }, [userLocation, pickupCoord]);

  // Request & Fetch real GPS location on mount
  React.useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (isMounted && loc?.coords) {
            const userCoords = {
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
            };
            setUserLocation(userCoords);
            setPickupCoord(userCoords);
            if (mapRef.current?.animateToRegion) {
              mapRef.current.animateToRegion({
                latitude: userCoords.latitude,
                longitude: userCoords.longitude,
                latitudeDelta: 0.028,
                longitudeDelta: 0.028,
              }, 1000);
            }
            try {
              const geo = await Location.reverseGeocodeAsync(userCoords);
              if (geo && geo.length > 0) {
                const place = geo[0];
                const formatted = [place.name, place.street, place.subregion || place.city || place.region]
                  .filter(Boolean)
                  .join(', ');
                setPickup(formatted || 'Current Location');
              } else {
                setPickup('Current Location');
              }
            } catch (e) {
              setPickup('Current Location');
            }
          }
        }
      } catch (err) {
        console.log('Location request error:', err);
      } finally {
        if (isMounted) setLocationLoading(false);
      }
    })();
    return () => { isMounted = false; };
  }, []);

  const handlePickOnMap = () => {
    Alert.alert('Map Pick-up Spot', 'Tap anywhere on the map above to set your chauffeur meeting point.');
  };
  const region = {
    latitude: 9.0915,
    longitude: 7.4432,
    latitudeDelta: 0.0922,
    longitudeDelta: 0.0421,
  };

  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchTimeoutRef = React.useRef(null);

  const fetchLiveSuggestions = (query, inputType = 'pickup') => {
    if (!query || query.trim().length < 2) return;
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        setSearchLoading(true);
        const url = `https://api.locationiq.com/v1/autocomplete?key=pk.8ae3192c04f86a50c49464280dfb044e&q=${encodeURIComponent(query)}&countrycodes=ng&limit=6&format=json`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            const mapped = data.map((item, idx) => ({
              id: item.place_id || String(idx),
              title: item.display_name,
              lat: parseFloat(item.lat),
              lon: parseFloat(item.lon),
            }));
            setSearchResults(mapped);

            // Dynamically update coordinates as user is typing so pins & linking line update live
            const topMatch = mapped[0];
            if (topMatch && topMatch.lat && topMatch.lon) {
              if (inputType === 'pickup') {
                setPickupCoord({ latitude: topMatch.lat, longitude: topMatch.lon });
              } else if (inputType === 'dropoff') {
                setDropoffCoord({ latitude: topMatch.lat, longitude: topMatch.lon });
              }
            }
          }
        }
      } catch (e) {
      } finally {
        setSearchLoading(false);
      }
    }, 350);
  };

  const vehicleOptions = [
    { id: 'Economy', name: 'Economy', mult: 1, icon: 'car-outline', desc: 'Standard 4-seater' },
    { id: 'Comfort', name: 'Comfort', mult: 1.5, icon: 'car-sport-outline', desc: 'Air-conditioned Sedan' },
    { id: 'Executive', name: 'VIP Luxury', mult: 4.0, icon: 'diamond', desc: 'Executive Driver Fleet' },
  ];

  // Calculate pricing dynamically
  useEffect(() => {
    let base = 0;
    if (hireType === 'Driver only') {
      if (engagement === 'Hourly') base = 3000;
      if (engagement === 'Daily') base = 20000;
      if (engagement === 'Weekly') base = 100000;
      if (engagement === 'Monthly / Full-Time') base = 350000;
    } else {
      let carMultiplier = 1;
      const found = vehicleOptions.find((v) => v.id === hireVehicleType);
      if (found) carMultiplier = found.mult;

      if (engagement === 'Hourly') base = 6000 * carMultiplier;
      if (engagement === 'Daily') base = 45000 * carMultiplier;
      if (engagement === 'Weekly') base = 250000 * carMultiplier;
      if (engagement === 'Monthly / Full-Time') base = 900000 * carMultiplier;
    }

    const durationNum = parseInt(hireDuration, 10) || 1;
    const total = Math.round(base * durationNum);
    setHireSuggestedPrice(total);
    setHireOfferPrice(total);
  }, [hireType, engagement, hireDuration, hireVehicleType]);

  const handleOpenLocationPicker = async (type) => {
    setPickerType(type);
    if (type === 'pickup') {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (loc?.coords) {
            const newCoord = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
            setPickupCoord(newCoord);
            if (mapRef.current?.animateToRegion) {
              mapRef.current.animateToRegion({ ...newCoord, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 800);
            }
            const geo = await Location.reverseGeocodeAsync(newCoord);
            if (geo && geo.length > 0) {
              const item = geo[0];
              const parts = [item.street || item.name, item.district || item.subregion, item.city || item.region].filter(Boolean);
              const formatted = parts.join(', ');
              if (formatted) {
                setPickup(formatted);
                setActiveInput(null);
                return;
              }
            }
          }
        }
      } catch (e) {}
    }
    setPickerVisible(true);
  };

  const handleSavePickedLocation = ({ type, address: chosenAddress, coords: chosenCoords }) => {
    if (type === 'pickup') {
      setPickup(chosenAddress);
      if (chosenCoords) setPickupCoord(chosenCoords);
    } else {
      setDropoff(chosenAddress);
      if (chosenCoords) setDropoffCoord(chosenCoords);
    }
    setActiveInput(null);
  };

  // Bolt-style Bottom Sheet Animation & Snapping for Hire
  const { height: screenHeight } = Dimensions.get('window');
  const SNAP_COLLAPSED = 115; // Clean "Where to?" peek pill only
  const SNAP_MIDDLE = Math.round(screenHeight * 0.50); // Halfway (50% screen)
  const SNAP_EXPANDED = Math.round(screenHeight * 0.72); // Fluid slide keeping map visible at top (72%)

  // Default to middle (halfway) on load so Map floats at top and slide starts below it
  const [sheetState, setSheetState] = useState('middle');
  // Auto-expand sheet when keyboard opens so inputs and suggestions are never covered
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        snapSheetTo('expanded');
      }
    );
    return () => {
      showSub.remove();
    };
  }, []);
  const sheetHeightAnim = React.useRef(new Animated.Value(SNAP_MIDDLE)).current;
  const currentHeightRef = React.useRef(SNAP_MIDDLE);

  const snapSheetTo = (stateName) => {
    let target = SNAP_COLLAPSED;
    if (stateName === 'middle') target = SNAP_MIDDLE;
    if (stateName === 'expanded') target = SNAP_EXPANDED;

    currentHeightRef.current = target;
    setSheetState(stateName);
    Animated.spring(sheetHeightAnim, {
      toValue: target,
      damping: 24,
      stiffness: 220,
      mass: 0.8,
      useNativeDriver: false,
    }).start();
  };

  const panResponder = React.useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 3,
      onMoveShouldSetPanResponderCapture: (_, gesture) => Math.abs(gesture.dy) > 3,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockAppendedResponder: () => true,
      onPanResponderGrant: () => {
        sheetHeightAnim.stopAnimation();
        const currentVal = typeof sheetHeightAnim._value === 'number' ? sheetHeightAnim._value : currentHeightRef.current;
        currentHeightRef.current = currentVal;
      },
      onPanResponderMove: (_, gesture) => {
        const nextHeight = Math.min(
          SNAP_EXPANDED + 15,
          Math.max(SNAP_COLLAPSED - 10, currentHeightRef.current - gesture.dy)
        );
        sheetHeightAnim.setValue(nextHeight);
      },
      onPanResponderRelease: (_, gesture) => {
        const finalDy = gesture.dy;
        const finalVy = gesture.vy;

        // Quick tap: toggle state (< 10px drag)
        if (Math.abs(finalDy) < 10 && Math.abs(gesture.dx) < 10) {
          if (sheetState === 'collapsed') {
            snapSheetTo('middle');
          } else if (sheetState === 'middle') {
            snapSheetTo('expanded');
          } else {
            snapSheetTo('middle');
          }
          return;
        }

        // Swiped UP
        if (finalVy < -0.25 || finalDy < -35) {
          if (sheetState === 'collapsed') {
            snapSheetTo('middle');
          } else {
            snapSheetTo('expanded');
          }
        }
        // Swiped DOWN
        else if (finalVy > 0.25 || finalDy > 35) {
          if (sheetState === 'expanded') {
            snapSheetTo('middle');
          } else {
            snapSheetTo('collapsed');
          }
        }
        // Distance based closest snap point
        else {
          const currentHeight = currentHeightRef.current - finalDy;
          const distToCollapsed = Math.abs(currentHeight - SNAP_COLLAPSED);
          const distToMiddle = Math.abs(currentHeight - SNAP_MIDDLE);
          const distToExpanded = Math.abs(currentHeight - SNAP_EXPANDED);

          if (distToExpanded <= distToMiddle && distToExpanded <= distToCollapsed) {
            snapSheetTo('expanded');
          } else if (distToMiddle <= distToCollapsed) {
            snapSheetTo('middle');
          } else {
            snapSheetTo('collapsed');
          }
        }
      },
    })
  ).current;

  const adjustPrice = (amount) => {
    setHireOfferPrice((prev) => Math.max(2000, prev + amount));
  };

  const adjustDuration = (delta) => {
    setHireDuration((prev) => Math.max(1, (parseInt(prev, 10) || 1) + delta));
  };

  const applySchedulePreset = (preset) => {
    setScheduleType(preset);
    const newDate = new Date();
    if (preset === 'Now') {
      setHireStartDate(newDate);
    } else if (preset === 'Tomorrow') {
      newDate.setDate(newDate.getDate() + 1);
      newDate.setHours(8, 0, 0, 0); // 8:00 AM
      setHireStartDate(newDate);
    } else if (preset === 'Next Monday') {
      const day = newDate.getDay();
      const diff = (8 - day) % 7 || 7;
      newDate.setDate(newDate.getDate() + diff);
      newDate.setHours(8, 0, 0, 0);
      setHireStartDate(newDate);
    }
  };

  const onNativeDateChange = (event, selectedDate) => {
    setShowNativePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setHireStartDate(selectedDate);
      setScheduleType('Custom');
    }
  };

  const [checkingLaunchZone, setCheckingLaunchZone] = useState(false);

  const handleRequestHire = async () => {
    if (!pickup) {
      Alert.alert('Missing Location', 'Please specify where the driver should report / meet you.');
      return;
    }

    try {
      setCheckingLaunchZone(true);
      const addressParts = (pickup || '').split(',').map(s => s.trim()).filter(Boolean);
      const possibleCity = addressParts.length > 1 ? addressParts[addressParts.length - 2] : addressParts[0];
      const possibleState = addressParts.length > 0 ? addressParts[addressParts.length - 1] : '';

      const checkRes = await api.post('/launch-zone/check', {
        city: possibleCity,
        state: possibleState,
        location: pickup,
        mode: 'hire',
      }).catch(() => null);

      if (checkRes?.data && checkRes.data.allowed === false) {
        const threshold = checkRes.data.threshold || 10;
        const currentCount = checkRes.data.hire_driver_count || 0;
        const locationName = possibleCity || possibleState || 'this area';
        Alert.alert(
          'Onboarding in Progress',
          'OgaDriver requires at least ' + threshold + ' verified professional drivers before launching hire services in ' + locationName + ' to guarantee vetted quality (Currently ' + currentCount + '/' + threshold + ' drivers registered).\n\nWe are vetting new drivers daily.',
          [{ text: 'Got It' }]
        );
        return;
      }
    } catch (e) {
      console.log('Launch zone check error:', e);
    } finally {
      setCheckingLaunchZone(false);
    }

    // Show Trip Summary before dispatching
    setShowTripSummaryModal(true);
  };

  const dispatchHireConfirmed = async () => {
    setShowTripSummaryModal(false);
    try {
      const finalFare = hireOfferPrice; // 0% Commission: Driver receives 100% of hire contract

      const stopAddresses = stops.map((s) => s.address).filter(Boolean);
      const combinedNotes = [
        `Engagement: ${engagement} (${hireDuration})`,
        `Type: ${hireType}`,
        hireNotes,
        stopAddresses.length > 0 ? `Intermediate Stops: ${stopAddresses.join(' -> ')}` : null,
      ]
        .filter(Boolean)
        .join(' | ');

      await bookingService.createBooking({
        booking_mode: 'open_ride',
        currency: currencyCode,
        pickup_location: pickup || 'Pickup Point',
        dropoff_location: 'City Service / Dedicated Chauffeur',
        pickup_latitude: pickupCoord.latitude,
        pickup_longitude: pickupCoord.longitude,
        agreed_rate: finalFare,
        offer_price: finalFare,
        vehicle_type: hireType === 'Driver + car' ? hireVehicleType.toLowerCase() : 'standard',
        vehicle_required: hireType === 'Driver + car',
        payment_method: hirePaymentMethod.toLowerCase(),
        notes: combinedNotes,
        is_scheduled: scheduleType !== 'Now',
        scheduled_at: scheduleType === 'Now' ? null : hireStartDate.toISOString(),
      });

// 0% Commission: 100% of hire fee to driver, platform funded by driver subscriptions

      Alert.alert(
        'Hire Request Dispatched!',
        `Your driver hire request has been sent to verified drivers in your city!`
      );
    } catch (err) {
      console.log('Hire request error:', err);
      const errorMsg = err.response?.data?.message || 'Could not send your hire request. Please check your connection and try again.';
      Alert.alert('Hire Request Failed', errorMsg);
    }
  };

  const renderSuggestions = () => {
    if (!activeInput) return null;
    return (
      <View
        style={{
          backgroundColor: isDark ? '#121927' : '#ffffff',
          borderColor: isDark ? '#1e293b' : '#e2e8f0',
        }}
        className="border rounded-2xl shadow-xl mt-1 z-50 max-h-56 overflow-hidden"
      >
        {searchResults.map((item, index) => (
          <TouchableOpacity
            key={item.id}
            className={`flex-row items-center p-3.5 ${
              index !== searchResults.length - 1 ? 'border-b' : ''
            }`}
            style={{
              borderColor: isDark ? '#1e293b' : '#f1f5f9',
            }}
            onPress={() => {
              if (activeInput === 'pickup') {
                setPickup(item.title);
                if (item.lat && item.lon) setPickupCoord({ latitude: item.lat, longitude: item.lon });
              } else if (activeInput === 'dropoff') {
                setDropoff(item.title);
                if (item.lat && item.lon) setDropoffCoord({ latitude: item.lat, longitude: item.lon });
              }
              setActiveInput(null);
            }}
          >
            <View
              className="w-8 h-8 rounded-full items-center justify-center mr-3"
              style={{ backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : '#ecfdf5' }}
            >
              <Ionicons name="location-outline" size={18} color="#10b981" />
            </View>
            <Text
              style={{ color: isDark ? '#ffffff' : '#0f172a' }}
              className="text-xs font-semibold flex-1"
              numberOfLines={2}
            >
              {item.title}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: isDark ? '#090d16' : '#ffffff' }}>
      {/* TOP FLOATING HEADER (Overlaying Map) */}
      <View
        style={{
          position: 'absolute',
          top: Math.max(insets.top + 8, 16),
          right: 16,
          zIndex: 40,
        }}
      >
        {showMarketButton && (
          <TouchableOpacity
            onPress={() => {
              navigation.navigate('SearchDrivers');
            }}
            style={{
              backgroundColor: isDark ? 'rgba(18,25,39,0.92)' : 'rgba(255,255,255,0.95)',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
            }}
            className="px-3.5 h-11 rounded-2xl border items-center justify-center flex-row shadow-lg shadow-black/10"
            activeOpacity={0.7}
          >
            <Ionicons name="storefront-outline" size={16} color="#10b981" style={{ marginRight: 4 }} />
            <Text className="text-emerald-500 font-semibold text-xs">Market</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* FULL-SCREEN BOLT BACKGROUND MAP CANVAS (80%+ Screen View) */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} className="bg-[#f8fafc]">
        {Platform.OS !== 'web' && MapView && isGoogleMapsConfigured() ? (
          <MapView
            ref={mapRef}
            provider={PROVIDER_GOOGLE}
            style={{ width: '100%', height: '100%' }}
            initialRegion={userLocation ? {
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            } : region}
            customMapStyle={WHITE_GOOGLE_MAP_STYLE}
            onPress={handleMapPress}
          >
            {userLocation && <Marker coordinate={userLocation} pinColor="#10b981" title="Your Location" />}
            {pickup && <Marker coordinate={pickupCoord} pinColor="#008751" title="Pickup / Reporting Point" />}
            {dropoff && dropoffCoord && <Marker coordinate={dropoffCoord} pinColor="#ea4335" title="Destination" />}

            {/* Nearby Verified Drivers with Branded Car Markers */}
            {nearbyDrivers.map((d) => (
              <Marker
                key={d.id}
                coordinate={{ latitude: d.latitude, longitude: d.longitude }}
                title={`${d.name} (${d.vehicle})`}
                description="Verified Chauffeur Available"
              >
                <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: '#090d16',
                      borderWidth: 2.5,
                      borderColor: '#10b981',
                      alignItems: 'center',
                      justifyContent: 'center',
                      shadowColor: '#10b981',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.5,
                      shadowRadius: 5,
                      elevation: 6,
                    }}
                  >
                    <Ionicons name="car-sport" size={20} color="#10b981" />
                  </View>
                  <View
                    style={{
                      backgroundColor: '#10b981',
                      paddingHorizontal: 4,
                      paddingVertical: 1,
                      borderRadius: 4,
                      marginTop: -2,
                    }}
                  >
                    <Text style={{ color: '#090d16', fontSize: 8, fontWeight: '900' }}>{d.badge}</Text>
                  </View>
                </View>
              </Marker>
            ))}
          </MapView>
        ) : (
          <OpenStreetMap
            center={userLocation || (pickup ? pickupCoord : region)}
            userLocation={userLocation}
            pickup={pickup}
            dropoff={dropoff}
            pickupCoord={pickup ? pickupCoord : null}
            dropoffCoord={dropoff ? dropoffCoord : null}
            stops={stops}
            nearbyDrivers={nearbyDrivers}
            onLocationSelect={handleMapPress}
            isDark={isDark}
            interactive={true}
          />
        )}
      </View>

      
      {/* FLOATING TOP BACK BUTTON */}
      <View style={{ position: 'absolute', top: (insets?.top || 16) + 8, left: 16, zIndex: 60 }}>
        <TouchableOpacity
          onPress={() => {
            if (navigation?.canGoBack && navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('Ride', { screen: 'RideBooking' });
            }
          }}
          activeOpacity={0.8}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: isDark ? '#121927' : '#ffffff',
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 5,
            elevation: 8,
            borderWidth: 1,
            borderColor: isDark ? '#1e293b' : '#e2e8f0',
          }}
        >
          <Ionicons name="arrow-back" size={22} color={isDark ? '#ffffff' : '#0f172a'} />
        </TouchableOpacity>
      </View>

      {/* BOLT-STYLE SLIDING BOTTOM SHEET FOR HIRE */}
      <Animated.View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: sheetHeightAnim,
          backgroundColor: isDark ? '#090d16' : '#ffffff',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.15,
          shadowRadius: 16,
          elevation: 24,
          zIndex: 50,
          borderTopWidth: 1,
          borderColor: isDark ? '#1e293b' : '#f1f5f9',
        }}
      >
        {/* DRAG / TAP HANDLE */}
        <View
          {...panResponder.panHandlers}
          collapsable={false}
          style={{ width: '100%', height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' }}
        >
          <View
            style={{ backgroundColor: isDark ? '#475569' : '#cbd5e1' }}
            className="w-14 h-1.5 rounded-full"
          />
        </View>

        {sheetState === 'collapsed' ? (
          /* COLLAPSED VIEW: ONLY THE "WHERE TO?" SEARCH PILL (MATCHING BENCHMARK DESIGN) */
          <View {...panResponder.panHandlers} collapsable={false} className="px-4 pb-4">
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => {
                snapSheetTo('middle');
                setTimeout(() => (pickup ? dropoffInputRef.current?.focus() : pickupInputRef.current?.focus()), 250);
              }}
              style={{
                backgroundColor: isDark ? '#121927' : '#f1f5f9',
                borderColor: isDark ? '#1e293b' : '#e2e8f0',
              }}
              className="flex-row items-center border rounded-2xl px-4 py-3.5 shadow-sm"
            >
              <Ionicons name="search" size={20} color={isDark ? '#ffffff' : '#0f172a'} style={{ marginRight: 12 }} />
              <Text
                style={{ color: (dropoff || pickup) ? (isDark ? '#ffffff' : '#0f172a') : (isDark ? '#94a3b8' : '#64748b') }}
                className="text-base font-medium flex-1"
                numberOfLines={1}
              >
                {dropoff ? `To: ${dropoff}` : pickup ? `From: ${pickup}` : 'Where do you need a driver?'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* EXPANDED VIEW: HEADER WITH MINIMIZE BTN + FULL REPORTING INPUTS & FORM */
          <View className="flex-1">
            <View {...panResponder.panHandlers} collapsable={false} className="px-4 pb-2 pt-1 flex-row items-center justify-between">
              <View className="flex-row items-center">
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-semibold text-base mr-2">
                  Hire a Professional Driver
                </Text>
                {locationLoading && (
                  <View className="flex-row items-center">
                    <ActivityIndicator size="small" color="#10b981" />
                    <Text className="text-[10px] text-emerald-600 dark:text-emerald-400 ml-1">Locating...</Text>
                  </View>
                )}
              </View>
              <View className="flex-row items-center space-x-2">
                <TouchableOpacity
                  onPress={() => snapSheetTo(sheetState === 'collapsed' ? 'middle' : 'collapsed')}
                  className="p-2 rounded-full bg-slate-100 dark:bg-slate-800"
                  activeOpacity={0.7}
                >
                  <Ionicons name={sheetState === 'collapsed' ? 'chevron-up' : 'chevron-down'} size={18} color={isDark ? '#cbd5e1' : '#475569'} />
                </TouchableOpacity>
              </View>
            </View>

            {/* REPORTING LOCATION & ITINERARY */}
            <View className="px-4 pt-1 pb-2">
              {/* Reporting Location Input */}
              <View
                style={{
                  backgroundColor: isDark ? '#121927' : '#ffffff',
                  borderColor: activeInput === 'pickup' ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="flex-row items-center border rounded-2xl px-3.5 py-2.5 mb-1.5 shadow-sm"
              >
                <View className="w-3.5 h-3.5 rounded-full bg-emerald-500 mr-2.5 items-center justify-center">
                  <View className="w-1.5 h-1.5 rounded-full bg-white" />
                </View>
                <TextInput
                  ref={pickupInputRef}
                  placeholder="Where should the driver meet you?"
                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                  value={pickup}
                  onChangeText={(text) => {
                    setPickup(text);
                    setActiveInput('pickup');
                    fetchLiveSuggestions(text, 'pickup');
                  }}
                  onFocus={() => {
                    setActiveInput('pickup');
                    snapSheetTo('expanded');
                  }}
                  onSubmitEditing={() => {
                    if (searchResults.length > 0 && searchResults[0].lat) {
                      setPickup(searchResults[0].title);
                      setPickupCoord({ latitude: searchResults[0].lat, longitude: searchResults[0].lon });
                    }
                    setActiveInput(null);
                  }}
                  style={{ color: isDark ? '#ffffff' : '#0f172a' }}
                  className="flex-1 text-xs font-normal"
                />
                {/* Switching between Clear/Cancel and Map Location Icon */}
                {pickup ? (
                  <TouchableOpacity onPress={() => setPickup('')} className="p-1">
                    <Ionicons name="close-circle" size={17} color="#ef4444" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => {
                      handlePickOnMap();
                    }}
                    className="p-1"
                  >
                    <Ionicons name="location" size={17} color="#10b981" />
                  </TouchableOpacity>
                )}
              </View>
              {activeInput === 'pickup' && renderSuggestions()}

              {/* Destination Input for Hire */}
              <View
                style={{
                  backgroundColor: isDark ? '#121927' : '#ffffff',
                  borderColor: activeInput === 'dropoff' ? '#ea4335' : isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="flex-row items-center border rounded-2xl px-3.5 py-2.5 mb-1.5 shadow-sm"
              >
                <View className="w-3.5 h-3.5 rounded-full bg-rose-500 mr-2.5 items-center justify-center">
                  <View className="w-1.5 h-1.5 rounded-full bg-white" />
                </View>
                <TextInput
                  ref={dropoffInputRef}
                  placeholder="Where to? (Destination / Itinerary end)"
                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                  value={dropoff}
                  onChangeText={(text) => {
                    setDropoff(text);
                    setActiveInput('dropoff');
                    fetchLiveSuggestions(text, 'dropoff');
                  }}
                  onFocus={() => {
                    setActiveInput('dropoff');
                    snapSheetTo('expanded');
                  }}
                  onSubmitEditing={() => {
                    if (searchResults.length > 0 && searchResults[0].lat) {
                      setDropoff(searchResults[0].title);
                      setDropoffCoord({ latitude: searchResults[0].lat, longitude: searchResults[0].lon });
                    }
                    setActiveInput(null);
                  }}
                  style={{ color: isDark ? '#ffffff' : '#0f172a' }}
                  className="flex-1 text-xs font-normal"
                />
                {dropoff ? (
                  <TouchableOpacity onPress={() => { setDropoff(''); setDropoffCoord(null); }} className="p-1">
                    <Ionicons name="close-circle" size={17} color="#ef4444" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => setDropoff('City Service / Full Day Standby')}
                    className="p-1"
                  >
                    <Ionicons name="location" size={17} color="#ea4335" />
                  </TouchableOpacity>
                )}
              </View>
              {activeInput === 'dropoff' && renderSuggestions()}

              {/* CENTER ADD STOP ACTION BAR */}
              <View className="my-1.5 flex-row items-center justify-center">
                <View className="flex-1 h-[1px] bg-slate-200 dark:bg-slate-800" />
                <TouchableOpacity
                  onPress={addStop}
                  className="mx-3 flex-row items-center py-1 px-3 rounded-full bg-emerald-500/10 border border-emerald-500/30 active:bg-emerald-500/20"
                >
                  <Ionicons name="add-circle" size={13} color="#10b981" style={{ marginRight: 4 }} />
                  <Text className="text-emerald-500 font-normal text-[11px]">
                    + Add Stop (Stop & Continue)
                  </Text>
                </TouchableOpacity>
                <View className="flex-1 h-[1px] bg-slate-200 dark:bg-slate-800" />
              </View>

              {/* ITINERARY STOPS (STOP & CONTINUE) */}
              {stops.map((stopItem, index) => (
                <View key={stopItem.id} className="mb-1.5">
                  <View
                    style={{
                      backgroundColor: isDark ? '#121927' : '#ffffff',
                      borderColor: isDark ? '#1e293b' : '#e2e8f0',
                    }}
                    className="flex-row items-center border rounded-2xl px-3.5 py-2.5 shadow-sm"
                  >
                    <View className="w-3.5 h-3.5 rounded-full bg-sky-500 mr-2.5 items-center justify-center">
                      <Text className="text-[8px] text-white font-normal">{index + 1}</Text>
                    </View>
                    <TextInput
                      placeholder={`Stop ${index + 1} / Destination spot`}
                      placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                      value={stopItem.address}
                      onChangeText={(text) => updateStop(stopItem.id, text)}
                      style={{ color: isDark ? '#ffffff' : '#0f172a' }}
                      className="flex-1 text-xs font-normal"
                    />
                    {stopItem.address ? (
                      <TouchableOpacity onPress={() => updateStop(stopItem.id, '')} className="p-1 mr-1">
                        <Ionicons name="close-circle" size={16} color="#94a3b8" />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => updateStop(stopItem.id, 'Chauffeur Destination Pin')}
                        className="p-1 mr-1"
                      >
                        <Ionicons name="location" size={16} color="#0284c7" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => removeStop(stopItem.id)} className="p-1">
                      <Ionicons name="trash-outline" size={16} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>

            {/* EXPANDED / MIDDLE SCROLLABLE HIRE FORM */}
            <ScrollView
            className="flex-1 px-4 pt-1"
            contentContainerStyle={{ paddingBottom: 160 }}
            bounces={true}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={true}
          >

            {/* HIRE TYPE: DRIVER ONLY vs DRIVER + CAR */}
            <View className="flex-row space-x-3 mb-6">
              <TouchableOpacity
                onPress={() => setHireType('Driver only')}
                style={{
                  backgroundColor: hireType === 'Driver only'
                    ? isDark ? 'rgba(16,185,129,0.12)' : '#ecfdf5'
                    : isDark ? '#121927' : '#ffffff',
                  borderColor: hireType === 'Driver only' ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                  borderWidth: hireType === 'Driver only' ? 2 : 1,
                }}
                className="flex-1 py-4 px-3 rounded-2xl shadow-sm items-center justify-center relative overflow-hidden"
              >
                {hireType === 'Driver only' && (
                  <View className="absolute top-2.5 right-2.5">
                    <Ionicons name="checkmark-circle" size={16} color="#10b981" />
                  </View>
                )}
                <View
                  className="w-12 h-12 rounded-2xl items-center justify-center mb-2"
                  style={{
                    backgroundColor: hireType === 'Driver only'
                      ? '#10b981'
                      : isDark
                      ? '#1e293b'
                      : '#f1f5f9',
                  }}
                >
                  <Ionicons
                    name="person-outline"
                    size={22}
                    color={hireType === 'Driver only' ? '#ffffff' : isDark ? '#94a3b8' : '#475569'}
                  />
                </View>
                <Text
                  style={{ color: hireType === 'Driver only' ? '#10b981' : isDark ? '#ffffff' : '#0f172a' }}
                  className="font-normal text-sm text-center"
                >
                  Driver Only
                </Text>
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[11px] text-center mt-0.5">
                  Drive my own car
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setHireType('Driver + car')}
                style={{
                  backgroundColor: hireType === 'Driver + car'
                    ? isDark ? 'rgba(16,185,129,0.12)' : '#ecfdf5'
                    : isDark ? '#121927' : '#ffffff',
                  borderColor: hireType === 'Driver + car' ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                  borderWidth: hireType === 'Driver + car' ? 2 : 1,
                }}
                className="flex-1 py-4 px-3 rounded-2xl shadow-sm items-center justify-center relative overflow-hidden"
              >
                {hireType === 'Driver + car' && (
                  <View className="absolute top-2.5 right-2.5">
                    <Ionicons name="checkmark-circle" size={16} color="#10b981" />
                  </View>
                )}
                <View
                  className="w-12 h-12 rounded-2xl items-center justify-center mb-2"
                  style={{
                    backgroundColor: hireType === 'Driver + car'
                      ? '#10b981'
                      : isDark
                      ? '#1e293b'
                      : '#f1f5f9',
                  }}
                >
                  <Ionicons
                    name="car-outline"
                    size={22}
                    color={hireType === 'Driver + car' ? '#ffffff' : isDark ? '#94a3b8' : '#475569'}
                  />
                </View>
                <Text
                  style={{ color: hireType === 'Driver + car' ? '#10b981' : isDark ? '#ffffff' : '#0f172a' }}
                  className="font-normal text-sm text-center"
                >
                  Driver + Car
                </Text>
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[11px] text-center mt-0.5">
                  Driver brings vehicle
                </Text>
              </TouchableOpacity>
            </View>

            {/* CHOOSE A VEHICLE (WHEN DRIVER + CAR): EXECUTIVE VIP + 3 CENTERED ICONS */}
            {hireType === 'Driver + car' && (
              <View className="mb-6">
                <View className="flex-row items-center justify-between mb-2.5 px-1">
                  <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.35 }} className="font-normal text-sm">
                    Choose a Vehicle
                  </Text>
                  <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs">
                    Inspected & Fuel Ready
                  </Text>
                </View>

                {/* Centered 3-Column Vehicle Layout */}
                <View className="flex-row justify-between space-x-2.5 w-full">
                  {vehicleOptions.map((v) => {
                    const isSelected = hireVehicleType === v.id;
                    return (
                      <TouchableOpacity
                        key={v.id}
                        onPress={() => setHireVehicleType(v.id)}
                        style={{
                          backgroundColor: isSelected
                            ? isDark
                              ? 'rgba(16,185,129,0.12)'
                              : '#ecfdf5'
                            : isDark
                            ? '#121927'
                            : '#ffffff',
                          borderColor: isSelected ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                          borderWidth: isSelected ? 2 : 1,
                        }}
                        className="flex-1 py-3.5 px-1.5 rounded-2xl items-center justify-center shadow-sm"
                      >
                        {/* Centered Vehicle Icon */}
                        <View
                          className="w-12 h-12 rounded-2xl items-center justify-center mb-2"
                          style={{
                            backgroundColor: isSelected
                              ? '#10b981'
                              : isDark
                              ? '#1e293b'
                              : '#f1f5f9',
                          }}
                        >
                          <Ionicons
                            name={v.icon}
                            size={24}
                            color={isSelected ? '#ffffff' : isDark ? '#94a3b8' : '#475569'}
                          />
                        </View>

                        {/* Centered Label */}
                        <Text
                          style={{
                            color: isSelected ? '#10b981' : isDark ? '#ffffff' : '#0f172a', letterSpacing: -0.3 }}
                          className="font-normal text-center text-xs"
                          numberOfLines={1}
                        >
                          {v.name}
                        </Text>
                        <Text
                          style={{ color: isDark ? '#94a3b8' : '#64748b' }}
                          className="text-[10px] text-center mt-0.5 font-normal"
                          numberOfLines={1}
                        >
                          {v.desc}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* ENGAGEMENT DURATION SELECTOR */}
            <View className="mb-6">
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.35 }} className="font-normal text-sm mb-2.5 px-1">
                Engagement
              </Text>
              <View className="flex-row space-x-2">
                {['Hourly', 'Daily', 'Weekly', 'Monthly / Full-Time'].map((type) => {
                  const isSelected = engagement === type;
                  return (
                    <TouchableOpacity
                      key={type}
                      onPress={() => setEngagement(type)}
                      style={{
                        backgroundColor: isSelected
                          ? '#10b981'
                          : isDark
                          ? '#121927'
                          : '#ffffff',
                        borderColor: isSelected ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                      }}
                      className="flex-1 py-2.5 px-1 rounded-2xl items-center justify-center border shadow-sm"
                    >
                      <Text
                        className="font-normal text-center text-[11px]"
                        style={{ color: isSelected ? '#ffffff' : isDark ? '#94a3b8' : '#475569' }}
                      >
                        {type.replace(' / ', '\n')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* UNIFIED ROW: DURATION & SCHEDULE IN ONE LINE */}
            <View className="mb-6">
              <View className="flex-row space-x-3 items-stretch">
                {/* Left Card: Number of Days / Duration Stepper */}
                <View
                  style={{
                    backgroundColor: isDark ? '#121927' : '#ffffff',
                    borderColor: isDark ? '#1e293b' : '#e2e8f0',
                  }}
                  className="flex-1 p-3 rounded-2xl border shadow-sm justify-between"
                >
                  <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="font-normal text-[11px] mb-1.5" numberOfLines={1}>
                    Duration ({engagement === 'Hourly' ? 'Hours' : engagement === 'Daily' ? 'Days' : engagement === 'Weekly' ? 'Weeks' : 'Months'})
                  </Text>

                  <View className="flex-row items-center justify-between">
                    <TouchableOpacity
                      onPress={() => adjustDuration(-1)}
                      className="w-8 h-8 rounded-lg bg-emerald-500/10 items-center justify-center border border-emerald-500/20"
                    >
                      <Ionicons name="remove" size={16} color="#10b981" />
                    </TouchableOpacity>

                    <View className="items-center px-1">
                      <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-normal text-lg">
                        {hireDuration}
                      </Text>
                      <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[9px] uppercase font-normal">
                        {engagement === 'Hourly' ? (hireDuration === 1 ? 'Hour' : 'Hours') : engagement === 'Daily' ? (hireDuration === 1 ? 'Day' : 'Days') : engagement === 'Weekly' ? (hireDuration === 1 ? 'Week' : 'Weeks') : (hireDuration === 1 ? 'Month' : 'Months')}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => adjustDuration(1)}
                      className="w-8 h-8 rounded-lg bg-emerald-500/10 items-center justify-center border border-emerald-500/20"
                    >
                      <Ionicons name="add" size={16} color="#10b981" />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Right Card: Schedule Toggle Button */}
                <TouchableOpacity
                  onPress={() => setShowScheduleMenu(!showScheduleMenu)}
                  style={{
                    backgroundColor: isDark ? '#121927' : '#ffffff',
                    borderColor: isDark ? '#1e293b' : '#e2e8f0',
                  }}
                  className="flex-1 p-3 rounded-2xl border shadow-sm justify-between"
                >
                  <View className="flex-row items-center justify-between">
                    <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="font-normal text-[11px]">
                      Schedule
                    </Text>
                    <Ionicons
                      name={showScheduleMenu ? 'chevron-up' : 'chevron-down'}
                      size={14}
                      color="#10b981"
                    />
                  </View>

                  <View className="flex-row items-center mt-1">
                    <View className="w-7 h-7 rounded-lg bg-emerald-500/15 items-center justify-center mr-2">
                      <Ionicons name="calendar-outline" size={15} color="#10b981" />
                    </View>
                    <View className="flex-1">
                      <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-normal text-xs" numberOfLines={1}>
                        {scheduleType === 'Now' ? 'Starts Now' : scheduleType}
                      </Text>
                      <Text style={{ color: '#10b981' }} className="text-[10px] font-normal" numberOfLines={1}>
                        {scheduleType === 'Now' ? 'Immediate' : hireStartDate.toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Collapsible Options Container */}
              {showScheduleMenu && (
                <View
                  style={{
                    backgroundColor: isDark ? '#0b111e' : '#ffffff',
                    borderColor: isDark ? '#1e293b' : '#e2e8f0',
                  }}
                  className="p-3.5 rounded-2xl border shadow-sm space-y-3 mt-1"
                >
                  {/* Flexible Quick Presets */}
                  <View className="flex-row space-x-2">
                    <TouchableOpacity
                      onPress={() => applySchedulePreset('Now')}
                      style={{
                        backgroundColor: scheduleType === 'Now'
                          ? isDark ? 'rgba(16,185,129,0.15)' : '#ecfdf5'
                          : isDark ? '#121927' : '#ffffff',
                        borderColor: scheduleType === 'Now' ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                      }}
                      className="flex-1 py-2 rounded-xl items-center justify-center border flex-row"
                    >
                      <Ionicons
                        name="flash"
                        size={13}
                        color={scheduleType === 'Now' ? '#10b981' : isDark ? '#94a3b8' : '#64748b'}
                        style={{ marginRight: 4 }}
                      />
                      <Text
                        style={{
                          color: scheduleType === 'Now' ? '#10b981' : isDark ? '#ffffff' : '#0f172a',
                        }}
                        className="font-normal text-xs uppercase"
                      >
                        Now
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => applySchedulePreset('Tomorrow')}
                      style={{
                        backgroundColor: scheduleType === 'Tomorrow'
                          ? isDark ? 'rgba(16,185,129,0.15)' : '#ecfdf5'
                          : isDark ? '#121927' : '#ffffff',
                        borderColor: scheduleType === 'Tomorrow' ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                      }}
                      className="flex-1 py-2 rounded-xl items-center justify-center border"
                    >
                      <Text
                        style={{
                          color: scheduleType === 'Tomorrow' ? '#10b981' : isDark ? '#ffffff' : '#0f172a',
                        }}
                        className="font-normal text-xs text-center"
                      >
                        Tomorrow 8am
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => applySchedulePreset('Next Monday')}
                      style={{
                        backgroundColor: scheduleType === 'Next Monday'
                          ? isDark ? 'rgba(16,185,129,0.15)' : '#ecfdf5'
                          : isDark ? '#121927' : '#ffffff',
                        borderColor: scheduleType === 'Next Monday' ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                      }}
                      className="flex-1 py-2 rounded-xl items-center justify-center border"
                    >
                      <Text
                        style={{
                          color: scheduleType === 'Next Monday' ? '#10b981' : isDark ? '#ffffff' : '#0f172a',
                        }}
                        className="font-normal text-xs text-center"
                      >
                        Next Monday
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Start Date & Time Status Bar */}
                  <TouchableOpacity
                    onPress={() => {
                      if (Platform.OS === 'web') {
                        setShowDatePickerModal(true);
                      } else {
                        setShowNativePicker(true);
                      }
                    }}
                    style={{
                      backgroundColor: scheduleType === 'Custom'
                        ? isDark ? 'rgba(16,185,129,0.15)' : '#ecfdf5'
                        : isDark ? '#121927' : '#f8fafc',
                      borderColor: scheduleType === 'Custom' ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                    }}
                    className="py-2.5 px-3.5 rounded-xl items-center justify-between flex-row border shadow-sm mt-2"
                  >
                    <View className="flex-row items-center">
                      <Ionicons
                        name="calendar-outline"
                        size={16}
                        color={scheduleType === 'Custom' ? '#10b981' : '#64748b'}
                        style={{ marginRight: 8 }}
                      />
                      <Text
                        style={{ color: isDark ? '#ffffff' : '#0f172a' }}
                        className="font-normal text-xs"
                      >
                        {scheduleType === 'Now'
                          ? 'Service Starts: Immediately (Now)'
                          : `Service Starts: ${hireStartDate.toLocaleDateString([], {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })} at ${hireStartDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                      </Text>
                    </View>

                    <Text className="text-emerald-500 font-normal text-xs">
                      {scheduleType === 'Custom' ? 'Custom' : 'Edit'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* SPECIAL INSTRUCTIONS / NOTES */}
            <View className="mb-6">
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.35 }} className="font-normal text-sm mb-2 px-1">
                Instructions / Preferences
              </Text>
              <View
                style={{
                  backgroundColor: isDark ? '#121927' : '#ffffff',
                  borderColor: isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="border rounded-2xl p-3.5 min-h-[90px] shadow-sm"
              >
                <TextInput
                  multiline
                  placeholder="e.g. Manual transmission expert needed, school runs, airport pickup, out-of-state trip..."
                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                  value={hireNotes}
                  onChangeText={setHireNotes}
                  style={{ color: isDark ? '#ffffff' : '#0f172a', textAlignVertical: 'top' }}
                  className="text-xs"
                />
              </View>
            </View>

            {/* SUGGESTED PRICE & COUNTER-OFFER BIDDING CARD */}
            <View
              style={{
                backgroundColor: isDark ? '#121927' : '#f0fdf4',
                borderColor: isDark ? '#1e293b' : '#bbf7d0',
              }}
              className="rounded-3xl p-5 mb-6 border shadow-xl"
            >
              <View className="flex-row justify-between items-center mb-3">
                <View className="flex-row items-center">
                  <Ionicons name="sparkles" size={16} color={isDark ? '#34d399' : '#059669'} />
                  <Text style={{ color: isDark ? '#6ee7b7' : '#047857' , letterSpacing: 0.6 }} className="text-xs font-bold uppercase ml-1.5">
                    Suggested Package Fare
                  </Text>
                </View>
                <Text style={{ color: isDark ? '#6ee7b7' : '#047857' }} className="font-bold text-sm">
                  ₦{hireSuggestedPrice.toLocaleString()}
                </Text>
              </View>

              <Text style={{ color: isDark ? '#94a3b8' : '#475569' }} className="text-xs font-medium mb-2 text-center">
                You offer: Set your budget
              </Text>

              {/* Offer Stepper */}
              <View 
                style={{ backgroundColor: isDark ? 'rgba(0,0,0,0.25)' : '#e2e8f0' }}
                className="flex-row justify-between items-center my-1 p-2 rounded-2xl"
              >
                <TouchableOpacity
                  onPress={() => adjustPrice(-1000)}
                  style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#ffffff', borderColor: isDark ? 'rgba(255,255,255,0.15)' : '#cbd5e1' }}
                  className="w-12 h-12 rounded-xl items-center justify-center border"
                >
                  <Ionicons name="remove" size={24} color={isDark ? '#ffffff' : '#0f172a'} />
                </TouchableOpacity>

                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.75 }} className="font-black text-3xl" numberOfLines={1} adjustsFontSizeToFit>
                  {currencySymbol}{hireOfferPrice.toLocaleString()}
                </Text>

                <TouchableOpacity
                  onPress={() => adjustPrice(1000)}
                  style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#ffffff', borderColor: isDark ? 'rgba(255,255,255,0.15)' : '#cbd5e1' }}
                  className="w-12 h-12 rounded-xl items-center justify-center border"
                >
                  <Ionicons name="add" size={24} color={isDark ? '#ffffff' : '#0f172a'} />
                </TouchableOpacity>
              </View>

              {usePointsDiscount ? (
                <View className="bg-emerald-400/20 py-1.5 px-3 rounded-xl border border-emerald-400/30 flex-row items-center justify-center mt-2 mb-1">
                  <Ionicons name="checkmark-circle" size={14} color="#34d399" style={{ marginRight: 4 }} />
                  <Text className="text-emerald-300 font-bold text-[11px]">
                    ₦2,000 Points Discount Applied (Original: ₦{hireOfferPrice.toLocaleString()})
                  </Text>
                </View>
              ) : null}

              {/* OGAPOINTS LOYALTY PERK BANNER (0% COMMISSION SAFE) */}
              <View className="mt-3 pt-3 border-t border-emerald-500/20 flex-row items-center justify-between">
                <View className="flex-row items-center flex-1 mr-2">
                  <View className="w-8 h-8 rounded-full bg-emerald-500/10 items-center justify-center mr-2.5 border border-emerald-500/20">
                    <Ionicons name="sparkles" size={16} color="#10b981" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-emerald-400 font-bold text-xs">
                      Earn +{pointsToEarn} OgaPoints on this contract
                    </Text>
                    <Text className="text-slate-400 text-[10px] mt-0.5">
                      Balance: {userPoints.toLocaleString()} pts • 100% of hire contract goes to driver
                    </Text>
                  </View>
                </View>
                <View className="bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                  <Text className="text-emerald-400 font-bold text-[10px]">0% Commission</Text>
                </View>
              </View>
            </View>

            {/* PAYMENT METHOD SELECTION */}
            <View className="mb-6">
              <View className="flex-row items-center justify-between mb-2.5 px-1">
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.35 }} className="font-normal text-sm">
                  Payment Method
                </Text>
                <TouchableOpacity
                  onPress={() => navigation.navigate('PaymentCards')}
                  className="flex-row items-center"
                >
                  <Ionicons name="card-outline" size={14} color="#10b981" style={{ marginRight: 3 }} />
                  <Text className="text-emerald-500 font-bold text-xs">Add Debit/Credit Card</Text>
                </TouchableOpacity>
              </View>
              <View className="flex-row space-x-2.5">
                {[
                  { id: 'Cash', icon: 'cash-outline', label: 'Cash' },
                  { id: 'Bank transfer', icon: 'swap-horizontal-outline', label: 'Transfer' },
                  { id: 'Wallet', icon: 'wallet-outline', label: 'In-App Wallet' },
                  { id: 'Card', icon: 'card-outline', label: 'Card' },
                ].map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => {
                      setHirePaymentMethod(item.id);
                      if (item.id === 'Card') {
                        navigation.navigate('PaymentCards');
                      }
                    }}
                    style={{
                      backgroundColor: hirePaymentMethod === item.id
                        ? isDark ? 'rgba(16,185,129,0.12)' : '#ecfdf5'
                        : isDark ? '#121927' : '#ffffff',
                      borderColor: hirePaymentMethod === item.id ? '#10b981' : isDark ? '#1e293b' : '#e2e8f0',
                      borderWidth: hirePaymentMethod === item.id ? 2 : 1,
                    }}
                    className="flex-1 py-3 rounded-2xl items-center justify-center flex-row shadow-sm"
                  >
                    <Ionicons
                      name={item.icon}
                      size={15}
                      color={hirePaymentMethod === item.id ? '#10b981' : isDark ? '#94a3b8' : '#64748b'}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={{
                        color: hirePaymentMethod === item.id ? '#10b981' : isDark ? '#ffffff' : '#0f172a',
                      }}
                      className="font-bold text-[11px]"
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* PRIMARY ACTION: REQUEST DRIVER HIRE */}
            <TouchableOpacity
              onPress={handleRequestHire}
              className="w-full py-4 rounded-2xl bg-emerald-500 active:bg-emerald-600 items-center justify-center shadow-xl shadow-emerald-500/25 flex-row mb-6"
            >
              <Ionicons name="send" size={18} color="#ffffff" style={{ marginRight: 8 }} />
              <Text style={{ letterSpacing: 0.8 }} className="text-white font-normal text-base uppercase">
                Request Driver Hire
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}
      </Animated.View>

      {/* CHAUFFEUR HIRE TRIP SUMMARY MODAL - FLOATING SAFELY ABOVE ANDROID NAVIGATION BUTTONS */}
      <Modal visible={showTripSummaryModal} transparent animationType="slide" onRequestClose={() => setShowTripSummaryModal(false)}>
        <View
          style={{
            paddingBottom: Platform.OS === 'android' ? Math.max(insets.bottom, 48) + 16 : Math.max(insets.bottom, 20) + 12,
          }}
          className="flex-1 bg-black/60 justify-end px-3"
        >
          <View
            style={{
              backgroundColor: isDark ? '#090d16' : '#ffffff',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
              maxHeight: '85%',
            }}
            className="rounded-3xl p-6 border shadow-2xl"
          >
            <View className="flex-row items-center justify-between mb-4">
              <View className="flex-row items-center">
                <Ionicons name="document-text-outline" size={22} color="#10b981" style={{ marginRight: 8 }} />
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.45 }} className="text-lg font-normal">
                  Chauffeur Hire Trip Summary
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowTripSummaryModal(false)}>
                <Ionicons name="close-circle" size={26} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={{ paddingBottom: 8 }}>
              {/* Reporting & Itinerary Card */}
              <View
                style={{
                  backgroundColor: isDark ? '#121927' : '#f8fafc',
                  borderColor: isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="p-4 rounded-2xl border mb-4"
              >
              {/* Pickup / Reporting Spot */}
              <View className="flex-row items-start mb-3">
                <View className="w-3.5 h-3.5 rounded-full bg-emerald-500 mr-3 mt-0.5 items-center justify-center">
                  <View className="w-1.5 h-1.5 rounded-full bg-white" />
                </View>
                <View className="flex-1">
                  <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[10px] font-normal uppercase">
                    Reporting Spot
                  </Text>
                  <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-normal">
                    {pickup || 'Reporting Spot'}
                  </Text>
                </View>
              </View>

              {/* Itinerary Stops */}
              {stops.map((s, idx) => (
                <View key={s.id} className="flex-row items-start mb-3 pl-0.5">
                  <View className="w-3.5 h-3.5 rounded-full bg-sky-500 mr-3 mt-0.5 items-center justify-center">
                    <Text className="text-[8px] text-white font-normal">{idx + 1}</Text>
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[10px] font-normal uppercase">
                      Itinerary Stop {idx + 1} (Stop & Continue)
                    </Text>
                    <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-normal">
                      {s.address || `Stop ${idx + 1}`}
                    </Text>
                  </View>
                </View>
              ))}

              {/* Hire Engagement details */}
              <View className="flex-row items-start">
                <View className="w-3.5 h-3.5 rounded-full bg-amber-500 mr-3 mt-0.5 items-center justify-center">
                  <View className="w-1.5 h-1.5 rounded-full bg-white" />
                </View>
                <View className="flex-1">
                  <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[10px] font-normal uppercase">
                    Engagement & Service Type
                  </Text>
                  <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-normal">
                    {`${hireType} • ${engagement} (${hireDuration} ${engagement === 'Hourly' ? 'hr' : engagement === 'Daily' ? 'day' : engagement === 'Weekly' ? 'wk' : 'mo'}${parseInt(hireDuration, 10) > 1 ? 's' : ''})`}
                  </Text>
                </View>
              </View>
            </View>

            {/* Hire Summary Grid */}
            <View className="flex-row space-x-2 mb-4">
              <View
                style={{
                  backgroundColor: isDark ? '#121927' : '#f8fafc',
                  borderColor: isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="flex-1 p-3 rounded-2xl border items-center"
              >
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[10px] font-normal">
                  Chauffeur
                </Text>
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-normal mt-0.5">
                  {hireType === 'Driver + car' ? hireVehicleType : 'Driver Only'}
                </Text>
              </View>

              <View
                style={{
                  backgroundColor: isDark ? '#121927' : '#f8fafc',
                  borderColor: isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="flex-1 p-3 rounded-2xl border items-center"
              >
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[10px] font-normal">
                  Reporting
                </Text>
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-normal mt-0.5">
                  {scheduleType === 'Now' ? 'Start Now' : 'Scheduled'}
                </Text>
              </View>

              <View
                style={{
                  backgroundColor: isDark ? '#121927' : '#f8fafc',
                  borderColor: isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="flex-1 p-3 rounded-2xl border items-center"
              >
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[10px] font-normal">
                  Payment
                </Text>
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="text-xs font-normal mt-0.5">
                  {hirePaymentMethod}
                </Text>
              </View>
            </View>

            {/* Fare & Rewards Row */}
            <View
              style={{
                backgroundColor: isDark ? '#121927' : '#ecfdf5',
                borderColor: '#10b981',
              }}
              className="p-3.5 rounded-2xl border flex-row items-center justify-between mb-5"
            >
              <View>
                <Text style={{ color: isDark ? '#94a3b8' : '#047857' }} className="text-[11px] font-normal">
                  Total Chauffeur Package
                </Text>
                <Text className="text-emerald-500 text-lg font-normal">
                  ₦{(usePointsDiscount ? Math.max(2000, hireOfferPrice - pointsDiscountValue) : hireOfferPrice).toLocaleString()}
                </Text>
              </View>
              <View className="items-end">
                <Text className="text-emerald-600 text-[11px] font-normal">
                  +{pointsToEarn} OgaPoints Cashback
                </Text>
                <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-[10px] font-normal">
                  {stops.length > 0 ? `${stops.length} stop(s) logged` : 'Single location'}
                </Text>
              </View>
            </View>

            {/* Confirm & Dispatch Button */}
            <TouchableOpacity
              onPress={dispatchHireConfirmed}
              className="w-full py-4 rounded-2xl bg-emerald-500 active:bg-emerald-600 items-center justify-center shadow-xl shadow-emerald-500/25 flex-row"
            >
              <Ionicons name="checkmark-circle" size={20} color="#ffffff" style={{ marginRight: 8 }} />
              <Text style={{ letterSpacing: 0.7 }} className="text-white font-normal text-sm uppercase">
                Confirm & Request Chauffeur Hire
              </Text>
            </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* FLEXIBLE DATE PICKER MODAL - FLOATING SAFELY ABOVE ANDROID NAVIGATION BUTTONS */}
      <Modal visible={showDatePickerModal} transparent animationType="slide" onRequestClose={() => setShowDatePickerModal(false)}>
        <View
          style={{
            paddingBottom: Platform.OS === 'android' ? Math.max(insets.bottom, 48) + 16 : Math.max(insets.bottom, 20) + 12,
          }}
          className="flex-1 bg-black/60 justify-end px-3"
        >
          <View
            style={{
              backgroundColor: isDark ? '#090d16' : '#ffffff',
              borderColor: isDark ? '#1e293b' : '#e2e8f0',
              maxHeight: '85%',
            }}
            className="rounded-3xl p-6 border shadow-2xl"
          >
            <View className="flex-row items-center justify-between mb-4">
              <Text style={{ color: isDark ? '#ffffff' : '#0f172a' , letterSpacing: -0.45 }} className="text-lg font-black">
                Flexible Hire Start Date
              </Text>
              <TouchableOpacity onPress={() => setShowDatePickerModal(false)}>
                <Ionicons name="close-circle" size={26} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={{ paddingBottom: 8 }}>

            <Text style={{ color: isDark ? '#94a3b8' : '#64748b' }} className="text-xs mb-4">
              Select when you need your chauffeur to report for duty:
            </Text>

            {/* Presets */}
            <View className="flex-row space-x-2 mb-4">
              <TouchableOpacity
                onPress={() => {
                  applySchedulePreset('Now');
                  setShowDatePickerModal(false);
                }}
                className="flex-1 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500 items-center"
              >
                <Text className="text-emerald-500 font-bold text-xs">Start Now</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  applySchedulePreset('Tomorrow');
                  setShowDatePickerModal(false);
                }}
                style={{
                  backgroundColor: isDark ? '#121927' : '#f8fafc',
                  borderColor: isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="flex-1 py-3 rounded-xl border items-center"
              >
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-xs">
                  Tomorrow 8am
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  applySchedulePreset('Next Monday');
                  setShowDatePickerModal(false);
                }}
                style={{
                  backgroundColor: isDark ? '#121927' : '#f8fafc',
                  borderColor: isDark ? '#1e293b' : '#e2e8f0',
                }}
                className="flex-1 py-3 rounded-xl border items-center"
              >
                <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-xs">
                  Next Monday
                </Text>
              </TouchableOpacity>
            </View>

            {/* Time Adjusters */}
            <Text style={{ color: isDark ? '#ffffff' : '#0f172a' }} className="font-bold text-xs mb-2">
              Preferred Reporting Hour:
            </Text>
            <View className="flex-row space-x-2 mb-6">
              {[
                { label: 'Morning (7:30 AM)', h: 7, m: 30 },
                { label: 'Business (9:00 AM)', h: 9, m: 0 },
                { label: 'Mid-Day (1:00 PM)', h: 13, m: 0 },
              ].map((t) => (
                <TouchableOpacity
                  key={t.label}
                  onPress={() => {
                    const d = new Date(hireStartDate);
                    d.setHours(t.h, t.m, 0, 0);
                    setHireStartDate(d);
                    setScheduleType('Custom');
                    setShowDatePickerModal(false);
                  }}
                  style={{
                    backgroundColor: isDark ? '#121927' : '#f1f5f9',
                    borderColor: isDark ? '#1e293b' : '#e2e8f0',
                  }}
                  className="flex-1 p-2.5 rounded-xl border items-center"
                >
                  <Text
                    style={{ color: isDark ? '#ffffff' : '#0f172a' }}
                    className="font-bold text-[10px] text-center"
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              onPress={() => {
                applySchedulePreset('Now');
                setShowDatePickerModal(false);
              }}
              className="w-full py-3.5 rounded-2xl bg-emerald-500 items-center justify-center"
            >
              <Text className="text-white font-black text-sm uppercase">Reset to Immediate (Now)</Text>
            </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* NATIVE DATETIMEPICKER (iOS/Android) */}
      {showNativePicker && Platform.OS !== 'web' && DateTimePicker && (
        <DateTimePicker
          value={hireStartDate}
          mode="datetime"
          display="default"
          onChange={onNativeDateChange}
        />
      )}
      {/* MAP LOCATION PICKER MODAL */}
      <MapLocationPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        placeType={pickerType}
        initialAddress={pickerType === 'pickup' ? pickup : dropoff}
        onSave={handleSavePickedLocation}
      />
    </SafeAreaView>
  );
}