import React, { useState, useEffect } from 'react';
import { Linking, View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert, BackHandler, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { jobService, authService } from '../../api/api';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import VipNdaModal from '../../components/VipNdaModal';
import OfflineMeshService from '../../services/OfflineMeshService';


  const getSafeStringMessage = (err, fallback = 'Operation failed. Please try again.') => {
    if (!err) return fallback;
    const resData = err?.response?.data || err;
    if (typeof resData?.message === 'string' && resData.message.trim()) {
      return resData.message;
    }
    if (resData?.errors && typeof resData.errors === 'object') {
      const list = Object.values(resData.errors).flat();
      if (list.length > 0 && typeof list[0] === 'string') return list[0];
    }
    if (typeof resData === 'string' && resData.trim() && !resData.startsWith('<')) {
      return resData;
    }
    if (typeof err?.message === 'string' && err.message.trim()) {
      return err.message;
    }
    return fallback;
  };

  const handleNavigate = async (lat, lng) => {
    if (lat && lng) {
      try {
        const url = Platform.OS === 'ios'
          ? `maps://app?daddr=${lat},${lng}`
          : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
        const canOpen = await Linking.canOpenURL(url).catch(() => false);
        if (canOpen) {
          await Linking.openURL(url);
        } else {
          await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
        }
      } catch (err) {
        console.warn('Navigation open error', err);
      }
    } else {
      Alert.alert('Error', 'Location coordinates are not available.');
    }
  };

export default function JobDetailsScreen({ route, navigation }) {
 const { jobId } = route.params;
 const [job, setJob] = useState(null);
 const [loading, setLoading] = useState(true);
 const [applying, setApplying] = useState(false);
 const [showNdaModal, setShowNdaModal] = useState(false);
 
 // Route Data for Live Map
 const [routeCoordinates, setRouteCoordinates] = useState([]);
 const [routeStats, setRouteStats] = useState(null);

 useEffect(() => {
 loadJobDetails();
 }, [jobId]);

 useEffect(() => {
 if (job?.status === 'active' || job?.status === 'in_progress') {
 OfflineMeshService.startMonitoring(job.id);
 }
 return () => OfflineMeshService.stopMonitoring();
 }, [job?.status]);

 const loadJobDetails = async () => {
 try {
 setLoading(true);
 const response = await jobService.getJob(jobId);
 setJob(response.data);
 
 if (response.data.stealth_mode && !response.data.nda_signed_at) {
 setShowNdaModal(true);
 }
 
 // Fetch Live Route from OSRM
 if (response.data.pickup_latitude && response.data.dropoff_latitude) {
 try {
 const osrmResponse = await axios.get(
 `https://router.project-osrm.org/route/v1/driving/${response.data.pickup_longitude},${response.data.pickup_latitude};${response.data.dropoff_longitude},${response.data.dropoff_latitude}?overview=full&geometries=geojson`
 );
 if (osrmResponse.data.routes && osrmResponse.data.routes[0]) {
 const route = osrmResponse.data.routes[0];
 const coords = route.geometry.coordinates.map(c => ({ latitude: c[1], longitude: c[0] }));
 setRouteCoordinates(coords);
 setRouteStats({
 distance: (route.distance / 1000).toFixed(1),
 duration: Math.ceil(route.duration / 60)
 });
 }
 } catch (e) {
 console.error("OSRM Map Error:", e);
 }
 }
 } catch (error) {
 console.error('Error loading job details:', error);
 Alert.alert('Error', 'Failed to load job details');
 navigation.goBack();
 } finally {
 setLoading(false);
 }
 };
  const handleApply = async () => {
    Alert.alert(
      'Confirm Job Application',
      'Applying for this job costs 1 Hire Point (₦150). Would you like to proceed?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Apply (₦150)',
          onPress: async () => {
            try {
              setApplying(true);
              const res = await jobService.applyForJob(jobId, {
                proposed_amount: job.amount,
                cover_letter: '',
              });
              Alert.alert('Success', res?.message || 'Application submitted successfully!', [
                { text: 'OK', onPress: () => navigation.goBack() }
              ]);
            } catch (error) {
              const resData = error.response?.data;
              if (error.response?.status === 402 || resData?.requires_hire_points) {
                Alert.alert(
                  'Hire Points Required',
                  resData?.message || 'Drivers without car use Hire Points (₦150 per application). Minimum wallet deposit is ₦5,000.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Top Up Wallet (₦5,000)',
                      onPress: () => {
                        try {
                          navigation.navigate('DriverWallet', { initialAmount: '5000' });
                        } catch (e) {
                          navigation.navigate('Wallet', { initialAmount: '5000' });
                        }
                      }
                    }
                  ]
                );
              } else if (resData?.requires_subscription) {
                Alert.alert(
                  'Active Subscription Required',
                  resData?.message || 'Drivers with car require an active hailing subscription to apply.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'View Plans',
                      onPress: () => navigation.navigate('DriverSubscription')
                    }
                  ]
                );
              } else {
                Alert.alert('Error', resData?.message || 'Failed to apply for job. Please try again.');
              }
            } finally {
              setApplying(false);
            }
          }
        }
      ]
    );
  };

 if (loading) {
 return (
 <SafeAreaView className="flex-1 bg-white dark:bg-corporateNavy items-center justify-center">
 <ActivityIndicator color="#10b981" size="large" />
 </SafeAreaView>
 );
 }

 if (!job) return null;

 return (
 <SafeAreaView className="flex-1 bg-white dark:bg-corporateNavy">
 <VipNdaModal 
 visible={showNdaModal}
 jobId={job.id}
 onSigned={() => {
 setShowNdaModal(false);
 loadJobDetails();
 }}
 onCancel={() => {
 setShowNdaModal(false);
 navigation.goBack();
 }}
 />

 <View className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex-row items-center">
 <View>
 <Text style={{ letterSpacing: 2 }} className="text-xl font-normal text-slate-900 dark:text-white uppercase">Job Details</Text>
 </View>
 </View>

 <ScrollView className="flex-1 px-6 pt-6">


 <View className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-6">
 <View className="flex-row justify-between items-start mb-4">
 <View className="flex-1 mr-2">
 <Text style={{ letterSpacing: -0.6 }} className="text-slate-900 dark:text-white text-2xl font-black uppercase" numberOfLines={2}>{job.title}</Text>
 <Text className="text-brandMint font-mono text-xs mt-1" numberOfLines={1}>Ref: #JOB-{job.id}</Text>
 </View>
 <View className="bg-brandMint px-4 py-2 rounded-xl" style={{ maxWidth: 140 }}>
 <Text className="text-corporateNavy font-black text-lg" numberOfLines={1} adjustsFontSizeToFit>₦{job.amount?.toLocaleString()}</Text>
 </View>
 </View>

 <View className="space-y-4 mb-6">
 <View className="flex-row items-start">
 <Ionicons name="location" size={18} color="#64748b" />
 <View className="ml-3">
 <Text style={{ letterSpacing: 1 }} className="text-slate-500 font-mono text-[10px] uppercase">Pickup</Text>
 <Text className="text-slate-900 dark:text-white font-bold">{job.stealth_mode && !job.nda_signed_at ? 'HIDDEN (Private Route)' : job.pickup_location}</Text>
 </View>
 </View>
 <View className="flex-row items-start">
 <Ionicons name="flag" size={18} color="#64748b" />
 <View className="ml-3">
 <Text style={{ letterSpacing: 1 }} className="text-slate-500 font-mono text-[10px] uppercase">Dropoff</Text>
 <Text className="text-slate-900 dark:text-white font-bold">{job.stealth_mode && !job.nda_signed_at ? 'HIDDEN (Private Route)' : job.dropoff_location}</Text>
 </View>
 </View>
 <View className="flex-row items-start">
 <Ionicons name="cube" size={18} color="#64748b" />
 <View className="ml-3">
 <Text style={{ letterSpacing: 1 }} className="text-slate-500 font-mono text-[10px] uppercase">Vehicle Type</Text>
 <Text className="text-slate-900 dark:text-white font-bold uppercase">{job.vehicle_type?.replace(/_/g, ' ')}</Text>
 </View>
 </View>
 <View className="flex-row items-start">
 <Ionicons name="time" size={18} color="#64748b" />
 <View className="ml-3">
 <Text style={{ letterSpacing: 1 }} className="text-slate-500 font-mono text-[10px] uppercase">Date & Time</Text>
 <Text className="text-slate-900 dark:text-white font-bold">{new Date(job.pickup_time).toLocaleString()}</Text>
 </View>
 </View>
 </View>

 <View className="border-t border-slate-200 dark:border-slate-800 pt-6">
 <Text style={{ letterSpacing: 1 }} className="text-slate-500 font-mono text-[10px] uppercase mb-2">Description</Text>
 <Text className="text-slate-600 dark:text-slate-300 leading-6">{job.description}</Text>
 </View>
 </View>

  {/* RIDER CABIN STANDARDS & ADHERENCE */}
 {job?.special_requirements && (
 <View className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 mb-6">
 <View className="flex-row items-center mb-2">
 <Ionicons name="sparkles" size={16} color="#10b981" />
 <Text style={{ letterSpacing: 0.6 }} className="text-emerald-500 font-bold text-xs uppercase ml-2">
 Passenger Cabin Standards (Driver Adherence)
 </Text>
 </View>
 <View className="flex-row flex-wrap gap-2 mt-1 mb-2">
 {(Array.isArray(job.special_requirements)
 ? job.special_requirements
 : typeof job.special_requirements === 'string'
 ? [job.special_requirements]
 : Object.keys(job.special_requirements || {})
 ).map((req, rIdx) => (
 <View key={rIdx} className="bg-white dark:bg-slate-900 border border-emerald-500/40 px-3 py-1.5 rounded-lg">
 <Text className="text-slate-900 dark:text-white font-bold text-xs">
 {typeof req === 'string' ? req : JSON.stringify(req)}
 </Text>
 </View>
 ))}
 </View>
 <Text className="text-slate-500 text-[11px] italic">
 ✓ Driver has agreed to fulfill these passenger requirements during the active trip.
 </Text>
 </View>
 )}

 <View className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-10">
 <Text style={{ letterSpacing: 1 }} className="text-slate-500 font-mono text-[10px] uppercase mb-4">Hirer Information</Text>
 <View className="flex-row items-center">
 <View className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center mr-4 border border-brandMint/30">
 <Text className="text-brandMint font-black text-xl">{job.hirer?.user?.name?.charAt(0)}</Text>
 </View>
 <View>
 <Text className="text-slate-900 dark:text-white font-bold text-lg">{job.hirer?.user?.name}</Text>
 <View className="flex-row items-center mt-1">
 <Ionicons name="star" size={12} color="#10b981" />
 <Text className="text-slate-500 dark:text-slate-400 text-xs ml-1">{job.hirer?.rating || 'No ratings'}</Text>
 </View>
 </View>
 </View>
 </View>
 </ScrollView>

 <View className="px-6 py-6 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-corporateNavy">
       {!job.has_applied && (
        <View className="mb-3 flex-row items-center justify-between bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2 rounded-xl">
          <View className="flex-row items-center flex-1 mr-2">
            <Ionicons name="flash" size={14} color="#10b981" style={{ marginRight: 6 }} />
            <Text className="text-emerald-500 text-[11px] font-bold">
              Points: ₦150/job • Min Deposit ₦5,000
            </Text>
          </View>
          <Text className="text-slate-400 text-[10px]">Drivers w/o Car</Text>
        </View>
      )}
      {!job.has_applied ? (
 <TouchableOpacity
 className={`bg-brandMint py-4 rounded-xl items-center justify-center ${applying ? 'opacity-70' : ''}`}
 onPress={handleApply}
 disabled={applying}
 >
 {applying ? (
 <ActivityIndicator color="#0f172a" />
 ) : (
 <Text style={{ letterSpacing: 1.4 }} className="text-corporateNavy font-black text-sm uppercase">Apply for Job</Text>
 )}
 </TouchableOpacity>
 ) : (
 <View className="bg-slate-100 dark:bg-slate-800 py-4 rounded-xl items-center border border-slate-300 dark:border-slate-700">
 <Text style={{ letterSpacing: 1.4 }} className="text-slate-500 dark:text-slate-400 font-bold uppercase">Already Applied</Text>
 </View>
 )}
 </View>
 </SafeAreaView>
 );
}

