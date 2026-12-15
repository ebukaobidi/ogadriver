import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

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
      return await SecureStore.setItemAsync(key, value);
    } catch (e) {}
  },
};

const STORAGE_KEY_USER_DESTINATIONS = 'user_destination_activity_history';

/**
 * Curated high-traffic Nigerian landmarks categorized by activity type.
 */
export const POPULAR_PLACES_NIGERIA = [
  // ─── AIRPORTS & TRAVEL HUBS ───
  {
    id: 'apt-lag-mma2',
    title: 'Murtala Muhammed Airport 2 (MMA2)',
    subtitle: 'Domestic Terminal, Ikeja, Lagos',
    category: 'Airport',
    activityType: 'travel',
    icon: 'airplane',
    lat: 6.5898,
    lon: 3.3578,
  },
  {
    id: 'apt-lag-intl',
    title: 'Murtala Muhammed International Airport (MMIA)',
    subtitle: 'International Wing, Ikeja, Lagos',
    category: 'Airport',
    activityType: 'travel',
    icon: 'airplane',
    lat: 6.5774,
    lon: 3.3211,
  },
  {
    id: 'apt-abj-naia',
    title: 'Nnamdi Azikiwe International Airport',
    subtitle: 'Airport Road, Abuja FCT',
    category: 'Airport',
    activityType: 'travel',
    icon: 'airplane',
    lat: 9.0065,
    lon: 7.2631,
  },
  {
    id: 'apt-phc-omg',
    title: 'Port Harcourt International Airport',
    subtitle: 'Omagwa, Port Harcourt, Rivers',
    category: 'Airport',
    activityType: 'travel',
    icon: 'airplane',
    lat: 5.0155,
    lon: 6.9496,
  },
  {
    id: 'apt-kano-mak',
    title: 'Mallam Aminu Kano International Airport',
    subtitle: 'Airport Road, Kano',
    category: 'Airport',
    activityType: 'travel',
    icon: 'airplane',
    lat: 12.0476,
    lon: 8.5246,
  },
  {
    id: 'apt-enu-akanu',
    title: 'Akanu Ibiam International Airport',
    subtitle: 'Airport Road, Emene, Enugu',
    category: 'Airport',
    activityType: 'travel',
    icon: 'airplane',
    lat: 6.4743,
    lon: 7.5620,
  },

  // ─── SHOPPING MALLS & ENTERTAINMENT ───
  {
    id: 'mall-lag-icm',
    title: 'Ikeja City Mall (ICM)',
    subtitle: 'Alausa, Ikeja, Lagos',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 6.6186,
    lon: 3.3585,
  },
  {
    id: 'mall-lag-palms',
    title: 'The Palms Shopping Mall',
    subtitle: 'Bisway Street, Lekki Phase 1, Lagos',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 6.4357,
    lon: 3.4475,
  },
  {
    id: 'mall-lag-maryland',
    title: 'Maryland Mall (Big Black Box)',
    subtitle: 'Ikorodu Road, Maryland, Lagos',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 6.5701,
    lon: 3.3664,
  },
  {
    id: 'mall-lag-novare',
    title: 'Novare Lekki Mall (Shoprite Sangotedo)',
    subtitle: 'Lekki-Epe Expressway, Sangotedo, Lagos',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 6.4728,
    lon: 3.6265,
  },
  {
    id: 'mall-abj-jabi',
    title: 'Jabi Lake Mall',
    subtitle: 'Bala Sokoto Way, Jabi, Abuja FCT',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 9.0766,
    lon: 7.4258,
  },
  {
    id: 'mall-abj-ceddi',
    title: 'Ceddi Plaza',
    subtitle: 'Tafawa Balewa Way, CBD, Abuja',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 9.0558,
    lon: 7.4921,
  },
  {
    id: 'mall-phc-spar',
    title: 'Port Harcourt Mall (SPAR Complex)',
    subtitle: 'Azikiwe Road, Old GRA, Port Harcourt',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 4.7774,
    lon: 7.0134,
  },
  {
    id: 'mall-ibd-palms',
    title: 'The Palms Mall Ibadan',
    subtitle: 'Ring Road, Ibadan, Oyo State',
    category: 'Mall',
    activityType: 'leisure',
    icon: 'cart',
    lat: 7.3592,
    lon: 3.8643,
  },

  // ─── POPULAR MARKETS ───
  {
    id: 'mkt-lag-balogun',
    title: 'Balogun International Market',
    subtitle: 'Lagos Island, Lagos',
    category: 'Market',
    activityType: 'shopping',
    icon: 'basket',
    lat: 6.4566,
    lon: 3.3862,
  },
  {
    id: 'mkt-lag-compvillage',
    title: 'Computer Village',
    subtitle: 'Otigba Street, Ikeja, Lagos',
    category: 'Market',
    activityType: 'shopping',
    icon: 'hardware-chip',
    lat: 6.5982,
    lon: 3.3421,
  },
  {
    id: 'mkt-lag-mile12',
    title: 'Mile 12 Produce Market',
    subtitle: 'Ikorodu Road, Ketu, Lagos',
    category: 'Market',
    activityType: 'shopping',
    icon: 'basket',
    lat: 6.6083,
    lon: 3.3897,
  },
  {
    id: 'mkt-lag-alaba',
    title: 'Alaba International Market',
    subtitle: 'Ojo, Lagos',
    category: 'Market',
    activityType: 'shopping',
    icon: 'basket',
    lat: 6.4619,
    lon: 3.1908,
  },
  {
    id: 'mkt-abj-wuse',
    title: 'Wuse Modern Market',
    subtitle: 'Wuse Zone 5, Abuja FCT',
    category: 'Market',
    activityType: 'shopping',
    icon: 'basket',
    lat: 9.0664,
    lon: 7.4649,
  },
  {
    id: 'mkt-abj-garki',
    title: 'Garki Ultra-Modern Market',
    subtitle: 'Garki 2, Abuja FCT',
    category: 'Market',
    activityType: 'shopping',
    icon: 'basket',
    lat: 9.0287,
    lon: 7.4891,
  },
  {
    id: 'mkt-abj-utako',
    title: 'Utako Modern Market',
    subtitle: 'Utako District, Abuja FCT',
    category: 'Market',
    activityType: 'shopping',
    icon: 'basket',
    lat: 9.0652,
    lon: 7.4418,
  },
  {
    id: 'mkt-phc-mile1',
    title: 'Mile 1 Market Port Harcourt',
    subtitle: 'Diobu, Port Harcourt, Rivers State',
    category: 'Market',
    activityType: 'shopping',
    icon: 'basket',
    lat: 4.7951,
    lon: 6.9972,
  },

  // ─── LUXURY & EXECUTIVE HOTELS ───
  {
    id: 'htl-lag-eko',
    title: 'Eko Hotels & Suites',
    subtitle: 'Adetokunbo Ademola St, Victoria Island, Lagos',
    category: 'Hotel',
    activityType: 'nightlife',
    icon: 'bed',
    lat: 6.4269,
    lon: 3.4312,
  },
  {
    id: 'htl-lag-radisson',
    title: 'Radisson Blu Anchorage Hotel',
    subtitle: 'Ozumba Mbadiwe Ave, Victoria Island, Lagos',
    category: 'Hotel',
    activityType: 'nightlife',
    icon: 'bed',
    lat: 6.4363,
    lon: 3.4221,
  },
  {
    id: 'htl-abj-transcorp',
    title: 'Transcorp Hilton Hotel',
    subtitle: '1 Aguiyi Ironsi St, Maitama, Abuja FCT',
    category: 'Hotel',
    activityType: 'nightlife',
    icon: 'bed',
    lat: 9.0789,
    lon: 7.4947,
  },
  {
    id: 'htl-abj-fraser',
    title: 'Fraser Suites Abuja',
    subtitle: 'Leventis Close, CBD, Abuja',
    category: 'Hotel',
    activityType: 'nightlife',
    icon: 'bed',
    lat: 9.0573,
    lon: 7.4854,
  },
  {
    id: 'htl-phc-presidential',
    title: 'Hotel Presidential',
    subtitle: 'Aba Road, Port Harcourt, Rivers State',
    category: 'Hotel',
    activityType: 'nightlife',
    icon: 'bed',
    lat: 4.8145,
    lon: 7.0178,
  },

  // ─── PLACES OF WORSHIP ───
  {
    id: 'rel-lag-rccg',
    title: 'RCCG Redemption City',
    subtitle: 'Km 46 Lagos-Ibadan Expressway, Ogun/Lagos',
    category: 'Church',
    activityType: 'worship',
    icon: 'business',
    lat: 6.7885,
    lon: 3.4754,
  },
  {
    id: 'rel-lag-canaanland',
    title: 'Living Faith Church (Canaanland)',
    subtitle: 'Km 10 Idiroko Road, Ota, Ogun/Lagos',
    category: 'Church',
    activityType: 'worship',
    icon: 'business',
    lat: 6.6738,
    lon: 3.1582,
  },
  {
    id: 'rel-lag-rock',
    title: 'The Rock Cathedral (House on the Rock)',
    subtitle: 'Conoil Junction, Lekki-Epe Expressway, Lekki, Lagos',
    category: 'Church',
    activityType: 'worship',
    icon: 'business',
    lat: 6.4448,
    lon: 3.5126,
  },
  {
    id: 'rel-lag-daystar',
    title: 'Daystar Christian Centre',
    subtitle: 'Plot A3C, Ikosi Road, Oregun, Ikeja, Lagos',
    category: 'Church',
    activityType: 'worship',
    icon: 'business',
    lat: 6.6111,
    lon: 3.3697,
  },
  {
    id: 'rel-abj-mosque',
    title: 'Abuja National Mosque',
    subtitle: 'Independence Ave, CBD, Abuja',
    category: 'Mosque',
    activityType: 'worship',
    icon: 'business',
    lat: 9.0583,
    lon: 7.4913,
  },
  {
    id: 'rel-abj-christian',
    title: 'National Christian Centre (Ecumenical Centre)',
    subtitle: 'Central Business District, Abuja FCT',
    category: 'Church',
    activityType: 'worship',
    icon: 'business',
    lat: 9.0532,
    lon: 7.4981,
  },
  {
    id: 'rel-lag-mosque',
    title: 'Lagos Central Mosque',
    subtitle: 'Nnamdi Azikiwe St, Lagos Island, Lagos',
    category: 'Mosque',
    activityType: 'worship',
    icon: 'business',
    lat: 6.4552,
    lon: 3.3887,
  },
];

/**
 * Calculates straight line distance in km between two GPS coordinates
 */
export function getDistanceKm(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 999999;
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Persists a user's selected or booked destination to build their dynamic activity profile
 */
export async function recordUserDestinationActivity(destination) {
  if (!destination || !destination.title) return;
  try {
    const raw = await Storage.getItemAsync(STORAGE_KEY_USER_DESTINATIONS);
    let history = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(history)) history = [];

    const normTitle = destination.title.trim().toLowerCase();
    const existingIndex = history.findIndex(
      (item) => item.title && item.title.trim().toLowerCase() === normTitle
    );

    const now = Date.now();
    if (existingIndex >= 0) {
      const item = history[existingIndex];
      item.count = (item.count || 1) + 1;
      item.lastVisited = now;
      if (destination.lat) item.lat = destination.lat;
      if (destination.lon) item.lon = destination.lon;
      if (destination.subtitle) item.subtitle = destination.subtitle;
      // Move to front
      history.splice(existingIndex, 1);
      history.unshift(item);
    } else {
      history.unshift({
        id: `act_${now}`,
        title: destination.title.trim(),
        subtitle: destination.subtitle || 'From your activity history',
        category: destination.category || 'Recent',
        activityType: destination.activityType || 'frequent',
        icon: 'time-outline',
        lat: destination.lat || null,
        lon: destination.lon || null,
        count: 1,
        lastVisited: now,
      });
    }

    // Keep top 20 recent activity destinations
    if (history.length > 20) history = history.slice(0, 20);

    await Storage.setItemAsync(STORAGE_KEY_USER_DESTINATIONS, JSON.stringify(history));
  } catch (err) {
    console.log('Error recording user activity destination:', err);
  }
}

/**
 * Loads the user's recorded destination activities
 */
export async function loadUserDestinationActivity() {
  try {
    const raw = await Storage.getItemAsync(STORAGE_KEY_USER_DESTINATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/**
 * Evaluates contextual activity score based on the current hour of day and day of the week
 */
function getTemporalActivityBoost(activityType, category) {
  const now = new Date();
  const hour = now.getHours();
  const day = now.getDay(); // 0 = Sunday, 5 = Friday, 6 = Saturday

  let boost = 0;

  // Sunday morning/afternoon worship boost
  if (day === 0 && (category === 'Church' || activityType === 'worship')) {
    boost += hour >= 6 && hour <= 15 ? 40 : 20;
  }

  // Friday afternoon Jumat prayer boost
  if (day === 5 && (category === 'Mosque' || activityType === 'worship')) {
    boost += hour >= 11 && hour <= 15 ? 40 : 15;
  }

  // Weekend shopping & market peak (Saturday 9am - 5pm, Sunday afternoon)
  if ((day === 6 || day === 0) && (activityType === 'shopping' || activityType === 'leisure')) {
    boost += hour >= 9 && hour <= 19 ? 30 : 10;
  }

  // Morning commute (Monday - Friday 6am - 10am)
  if (day >= 1 && day <= 5 && hour >= 6 && hour <= 10) {
    if (activityType === 'travel' || category === 'Airport') boost += 25;
  }

  // Evening dinner, lounge, hotel nightlife (6pm - 11pm)
  if (hour >= 18 && hour <= 23 && (activityType === 'nightlife' || category === 'Hotel' || category === 'Mall')) {
    boost += 25;
  }

  return boost;
}

/**
 * Generates dynamic activity-based suggestions combining:
 * 1. User's personal past trips & selected destinations (frequent & recent)
 * 2. Current temporal activity context (morning commute, Sunday church, Saturday market, evening hotel/lounge)
 * 3. Real-world distance from user's current GPS location
 */
export function getActivityBasedSuggestions({
  userCoords = null,
  userActivityHistory = [],
  pastBookings = [],
  limit = 8,
}) {
  const result = [];
  const seenTitles = new Set();

  // ─── STEP 1: Aggregate User's Personal Activity ───
  // Combine stored activity history and backend past bookings
  const personalDestinations = [...userActivityHistory];

  if (Array.isArray(pastBookings)) {
    pastBookings.forEach((b) => {
      const drop = b.dropoff_location || b.destination;
      if (drop && !personalDestinations.some((d) => d.title?.toLowerCase() === drop.toLowerCase())) {
        personalDestinations.push({
          id: `book_${b.id || Math.random()}`,
          title: drop,
          subtitle: 'From your completed rides',
          category: 'Past Trip',
          activityType: 'frequent',
          icon: 'car-outline',
          lat: parseFloat(b.dropoff_latitude || b.dropoff_lat) || null,
          lon: parseFloat(b.dropoff_longitude || b.dropoff_lng) || null,
          count: 1,
          lastVisited: new Date(b.created_at || Date.now()).getTime(),
        });
      }
    });
  }

  // Sort personal activity by visit frequency and recent recency
  personalDestinations.sort((a, b) => {
    const scoreA = (a.count || 1) * 20 + ((a.lastVisited || 0) / 1000000000);
    const scoreB = (b.count || 1) * 20 + ((b.lastVisited || 0) / 1000000000);
    return scoreB - scoreA;
  });

  // Add user personal frequent/recent destinations to the top
  for (const item of personalDestinations) {
    if (!item.title) continue;
    const lower = item.title.trim().toLowerCase();
    if (seenTitles.has(lower)) continue;
    seenTitles.add(lower);

    let formattedDistance = null;
    let distanceKm = null;
    if (userCoords && item.lat && item.lon) {
      distanceKm = getDistanceKm(userCoords.latitude, userCoords.longitude, item.lat, item.lon);
      formattedDistance = distanceKm < 1 ? `${Math.round(distanceKm * 1000)}m away` : `${distanceKm.toFixed(1)} km away`;
    }

    result.push({
      id: item.id || `hist_${Math.random()}`,
      title: item.title,
      subtitle: item.count > 1 ? `Frequent destination • ${item.count} trips` : (item.subtitle || 'Recent activity'),
      category: item.count > 1 ? 'FREQUENT' : 'RECENT',
      icon: item.count > 1 ? 'repeat-outline' : 'time-outline',
      lat: item.lat,
      lon: item.lon,
      isUserActivity: true,
      distanceKm,
      formattedDistance,
    });

    if (result.length >= 4) break; // Keep top personal favorites, leave room for contextual places
  }

  // ─── STEP 2: Score Popular Places by User Proximity + Temporal Activity Context ───
  const scoredPlaces = POPULAR_PLACES_NIGERIA.map((place) => {
    let distanceKm = 999999;
    let formattedDistance = '';
    if (userCoords && userCoords.latitude && userCoords.longitude) {
      distanceKm = getDistanceKm(userCoords.latitude, userCoords.longitude, place.lat, place.lon);
      formattedDistance = distanceKm < 1 ? `${Math.round(distanceKm * 1000)}m away` : `${distanceKm.toFixed(1)} km away`;
    }

    // Temporal bonus based on current time and day
    const temporalBoost = getTemporalActivityBoost(place.activityType, place.category);

    // Distance penalty: Closer places score higher
    const distanceScore = Math.max(0, 100 - distanceKm * 2.5);

    const totalScore = distanceScore + temporalBoost;

    // Dynamic contextual activity tag
    let dynamicCategory = place.category.toUpperCase();
    const now = new Date();
    const day = now.getDay();
    const hour = now.getHours();

    if (day === 0 && (place.category === 'Church' || place.category === 'Mosque')) {
      dynamicCategory = 'SUNDAY SERVICE';
    } else if (day === 5 && place.category === 'Mosque' && hour >= 11 && hour <= 15) {
      dynamicCategory = 'JUMAT PRAYER';
    } else if (hour >= 18 && hour <= 23 && (place.category === 'Hotel' || place.category === 'Mall')) {
      dynamicCategory = 'POPULAR TONIGHT';
    } else if ((day === 6 || day === 0) && place.category === 'Market') {
      dynamicCategory = 'WEEKEND MARKET';
    } else if (hour >= 6 && hour <= 10 && place.category === 'Airport') {
      dynamicCategory = 'MORNING FLIGHTS';
    }

    return {
      ...place,
      category: dynamicCategory,
      distanceKm,
      formattedDistance,
      score: totalScore,
      isUserActivity: false,
    };
  });

  // Sort by highest activity score
  scoredPlaces.sort((a, b) => b.score - a.score);

  // Append scored contextual places
  for (const place of scoredPlaces) {
    const lower = place.title.trim().toLowerCase();
    if (seenTitles.has(lower)) continue;
    seenTitles.add(lower);

    result.push(place);
    if (result.length >= limit) break;
  }

  return result;
}

/**
 * Backward compatibility helper
 */
export function getPopularPlacesAround(userCoords, limit = 8) {
  return getActivityBasedSuggestions({ userCoords, limit });
}
