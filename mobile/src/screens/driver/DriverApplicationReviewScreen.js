import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../../context/ThemeContext';
import { api, authService, driverService } from '../../api/api';
import OnboardingHeader from '../../components/OnboardingHeader';

/**
 * Step 3 of driver onboarding: verification. Every document selected here is
 * uploaded to the backend immediately (real file, real verification queue), and
 * the vehicle/licence/work data collected in Step 2 is persisted to the driver
 * profile before the partner dashboard opens.
 */
export default function DriverApplicationReviewScreen({ route, navigation }) {
  // Onboarding is intentionally ALWAYS light — calm and consistent across all
  // three steps regardless of the app's theme setting.
  const isDark = false;
  const driverStatus = route.params?.driverStatus || 'no_car';
  const registeredUser = route.params?.registeredUser || {};
  const isWithCar = driverStatus === 'with_car';
  const vehicleDetails = route.params?.vehicleDetails || null;
  const licenseNumber = route.params?.licenseNumber || '';
  const yearsExperience = route.params?.yearsExperience || '';
  const workPreferences = route.params?.workPreferences || {};

  // Doc IDs match the canonical backend document_type whitelist in DriverController.
  const commonDocs = [
    { id: 'driversLicense', type: 'drivers_license', title: "FRSC Driver's Licence", subtitle: 'Valid licence with expiry date', required: true, requiresExpiry: true },
    { id: 'identityCard', type: 'government_id', title: 'Government ID / NIN Slip', subtitle: 'National ID verification', required: true, requiresExpiry: false },
    { id: 'profilePhoto', type: 'profile_photo', title: 'Profile Photo', subtitle: 'Clear face selfie', required: true, requiresExpiry: false },
  ];

  const carDocs = [
    { id: 'vehicleRegistration', type: 'vehicle_registration', title: 'Vehicle License', subtitle: 'Proof of registration', required: true, requiresExpiry: true },
    { id: 'vehicleInsurance', type: 'insurance', title: 'Vehicle Insurance', subtitle: 'Valid insurance policy', required: false, requiresExpiry: true },
    { id: 'vehicleExterior', type: 'vehicle_exterior', title: 'Vehicle Exterior Photos', subtitle: 'Clear front, side & license plate views', required: true, requiresExpiry: false },
    { id: 'vehicleInterior', type: 'vehicle_interior', title: 'Vehicle Interior & Cabin', subtitle: 'Clean seats, dashboard & working AC', required: true, requiresExpiry: false },
  ];

  const requiredDocs = isWithCar ? [...commonDocs, ...carDocs] : commonDocs;
  const totalDocs = requiredDocs.length;

  const [uploadedDocs, setUploadedDocs] = useState({});
  const [uploadingDocId, setUploadingDocId] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [activeDoc, setActiveDoc] = useState(null);
  const [expiryDate, setExpiryDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [driverId, setDriverId] = useState(
    route.params?.registeredUser?.driver_id ||
    route.params?.registeredUser?.driver?.id ||
    null
  );

  const themeStyles = {
    screenBg: isDark ? '#090d16' : '#ffffff',
    cardBg: isDark ? '#121927' : '#f8fafc',
    cardBorder: isDark ? '#1e293b' : '#e2e8f0',
    titleText: isDark ? '#ffffff' : '#047857',
    primaryText: isDark ? '#ffffff' : '#0f172a',
    subText: isDark ? '#94a3b8' : '#64748b',
    brandGreen: isDark ? '#00e588' : '#059669',
    itemBg: isDark ? '#090d16' : '#ffffff',
    itemBorder: isDark ? '#1e293b' : '#e2e8f0',
  };

  useEffect(() => {
    const resolveDriver = async () => {
      const meRes = await api.get('/auth/me', { timeout: 8000 }).catch(() => null);
      const liveUser = meRes?.data?.user || meRes?.data?.data || (await authService.getUser().catch(() => null));
      const id = liveUser?.driver_id || liveUser?.driver?.id || null;
      setDriverId(id);
    };
    resolveDriver();
  }, []);

  const uploadedCount = Object.keys(uploadedDocs).length;
  const progressPercent = Math.round((uploadedCount / totalDocs) * 100);
  const missingRequired = requiredDocs.filter((d) => d.required && !uploadedDocs[d.id]);

  const openUploadModal = (doc) => {
    setActiveDoc(doc);
    setExpiryDate('');
    setModalVisible(true);
  };

  const handlePick = async (useCamera = false) => {
    try {
      let asset = null;
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Needed', 'Please allow camera access to snap your document.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({ quality: 0.8, allowsEditing: true });
        if (!res.canceled && res.assets?.[0]) asset = res.assets[0];
      } else {
        const res = await DocumentPicker.getDocumentAsync({
          type: ['image/*', 'application/pdf'],
          copyToCacheDirectory: true,
        });
        if (!res.canceled && res.assets?.[0]) asset = res.assets[0];
      }
      if (!asset) return;

      if (activeDoc?.requiresExpiry !== false) {
        const dateRe = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRe.test(expiryDate) || new Date(expiryDate) <= new Date()) {
          Alert.alert('Expiry Date Required', 'Enter the expiry date printed on the document as YYYY-MM-DD (must be a future date).');
          return;
        }
      }
      if (!driverId) {
        Alert.alert('Profile Not Ready', 'Your driver profile is still being created. Please try again in a moment.');
        return;
      }

      setModalVisible(false);
      setUploadingDocId(activeDoc.id);
      try {
        const formData = new FormData();
        formData.append('document_type', activeDoc.type);
        formData.append('document_number', 'N/A');
        if (expiryDate) {
          formData.append('expiry_date', expiryDate);
        }
        formData.append('file', {
          uri: asset.uri,
          name: asset.name || `${activeDoc.type}_${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        });
        await driverService.uploadDocument(driverId, formData);
        setUploadedDocs((prev) => ({ ...prev, [activeDoc.id]: { uploaded: true } }));
      } catch (error) {
        const resData = error.response?.data;
        const reason = typeof resData?.message === 'string'
          ? resData.message
          : (resData?.errors ? Object.values(resData.errors).flat()[0] : 'Could not upload. Please try again.');
        Alert.alert('Upload Failed', String(reason || 'Upload failed'));
      } finally {
        setUploadingDocId(null);
      }
    } catch (err) {
      console.log('Error picking document', err);
    }
  };

  const handleFinalSubmit = async () => {
    if (missingRequired.length > 0) {
      Alert.alert(
        'Documents Required',
        `Please upload: ${missingRequired.map((d) => d.title).join(', ')}. These are required before your application can be reviewed.`
      );
      return;
    }

    setSubmitting(true);
    try {
      // Persist the Step 2 profile data (licence, vehicle, preferences) now —
      // it previously lived only in navigation params and never reached the server.
      if (driverId) {
        // Licence & experience go on the driver record…
        await api.put(`/drivers/${driverId}`, {
          license_number: licenseNumber || undefined,
          years_of_experience: parseInt(yearsExperience, 10) || 0,
          has_vehicle: isWithCar,
          service_mode: isWithCar ? 'driver_with_vehicle' : 'driver_only',
        }).catch(() => null);

        // …vehicle details go through the dedicated vehicle endpoint.
        if (isWithCar && vehicleDetails) {
          await api.post('/drivers/update-vehicle', {
            make: vehicleDetails.make,
            model: vehicleDetails.model || null,
            year: vehicleDetails.year ? String(vehicleDetails.year) : null,
            color: vehicleDetails.colour || null,
            plate_number: vehicleDetails.plateNumber,
            ownership_type: vehicleDetails.ownershipType || 'personal',
            is_armored: !!vehicleDetails.isArmored,
            vehicle_type: vehicleDetails.vehicleTier || null,
          }).catch(() => null);
        }
      }

      const currentUser = await authService.getUser().catch(() => null);
      setSubmitting(false);
      Alert.alert(
        'Application Submitted',
        'Your documents are in the verification queue. You can track their status anytime under Profile → Documents.',
        [
          {
            text: 'Open Dashboard',
            onPress: () => {
              if (route.params?.onLogin && (currentUser || registeredUser?.id)) {
                route.params.onLogin(currentUser || registeredUser);
              } else {
                navigation.navigate('Login');
              }
            },
          },
        ]
      );
    } catch (e) {
      setSubmitting(false);
      navigation.navigate('Login');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeStyles.screenBg }}>
      {/* Aligned onboarding header: step progress */}
      <OnboardingHeader
        step={3}
        title="Verification & documents"
        subtitle="Upload your credentials"
      />

      <ScrollView className="flex-1 px-5 pt-5 pb-12" showsVerticalScrollIndicator={false}>
        {/* Summary Notice */}
        <View
          style={{
            backgroundColor: isDark ? '#121927' : '#ecfdf5',
            borderColor: isDark ? '#00e588' : '#a7f3d0',
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4"
        >
          <View className="flex-row items-center mb-1">
            <Ionicons name="shield-checkmark" size={18} color="#00e588" style={{ marginRight: 6 }} />
            <Text style={{ color: themeStyles.primaryText }} className="font-bold text-sm">
              Document Upload
            </Text>
          </View>
          <Text style={{ color: themeStyles.subText }} className="text-xs">
            Upload your Driver's Licence and ID now — required documents must be uploaded before your application is submitted for review.
          </Text>
        </View>

        {/* Quality Standard Notice for With-Car Drivers */}
        {isWithCar && (
          <View
            style={{
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
              borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#bbf7d0',
              borderWidth: 1,
              borderRadius: 16,
              padding: 14,
              marginBottom: 16,
            }}
          >
            <View className="flex-row items-center mb-1.5">
              <Ionicons name="sparkles" size={16} color="#10b981" style={{ marginRight: 6 }} />
              <Text style={{ color: isDark ? '#34d399' : '#047857', fontSize: 13, fontWeight: '700' }}>
                Vehicle Quality Assurance
              </Text>
            </View>
            <Text style={{ color: themeStyles.subText, fontSize: 11.5, lineHeight: 17 }}>
              We maintain high vehicle standards for all on-demand trips. Please upload clear photos of your car's exterior and interior. If your vehicle does not meet on-demand standards, your application is automatically approved as a <Text style={{ fontWeight: '700', color: themeStyles.primaryText }}>Professional Driver for Hire</Text> so you can start taking private driving gigs immediately!
            </Text>
          </View>
        )}

        {/* Progress Card */}
        <View
          style={{ backgroundColor: themeStyles.cardBg, borderColor: themeStyles.cardBorder, borderWidth: 1 }}
          className="rounded-2xl p-4 mb-4"
        >
          <View className="flex-row items-center justify-between mb-2">
            <Text style={{ color: themeStyles.primaryText }} className="font-bold text-xs uppercase">
              Checklist
            </Text>
            <Text style={{ color: themeStyles.brandGreen }} className="font-bold text-xs">
              {uploadedCount}/{totalDocs} Uploaded
            </Text>
          </View>
          <View
            style={{ backgroundColor: themeStyles.itemBg, borderColor: themeStyles.cardBorder }}
            className="h-2 rounded-full overflow-hidden border"
          >
            <View
              style={{ width: `${progressPercent}%`, backgroundColor: themeStyles.brandGreen }}
              className="h-full rounded-full"
            />
          </View>
        </View>

        {/* Documents List */}
        <View className="mb-6">
          {requiredDocs.map((doc) => {
            const isUploaded = !!uploadedDocs[doc.id];
            const isUploading = uploadingDocId === doc.id;
            return (
              <TouchableOpacity
                key={doc.id}
                onPress={() => !isUploading && openUploadModal(doc)}
                disabled={isUploading}
                style={{
                  backgroundColor: isUploaded
                    ? isDark
                      ? 'rgba(0, 229, 136, 0.12)'
                      : 'rgba(5, 150, 105, 0.1)'
                    : themeStyles.cardBg,
                  borderColor: isUploaded ? themeStyles.brandGreen : themeStyles.cardBorder,
                  borderWidth: 1,
                }}
                className="flex-row items-center justify-between p-4 rounded-2xl mb-2.5"
              >
                <View className="flex-row items-center flex-1 mr-3">
                  <View
                    style={{
                      backgroundColor: isUploaded
                        ? themeStyles.brandGreen
                        : isDark
                        ? '#1e293b'
                        : '#e2e8f0',
                    }}
                    className="w-10 h-10 rounded-xl items-center justify-center mr-3"
                  >
                    {isUploading ? (
                      <ActivityIndicator size="small" color={themeStyles.brandGreen} />
                    ) : (
                      <Ionicons
                        name={isUploaded ? 'checkmark' : 'document-text-outline'}
                        size={18}
                        color={isUploaded ? '#090d16' : themeStyles.primaryText}
                      />
                    )}
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: themeStyles.primaryText }} className="font-semibold text-sm">
                      {doc.title}
                      {doc.required ? ' *' : ''}
                    </Text>
                    <Text style={{ color: themeStyles.subText }} className="text-xs mt-0.5">
                      {isUploaded ? 'Uploaded ✓ — pending verification' : doc.subtitle}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    backgroundColor: isUploaded ? 'transparent' : themeStyles.brandGreen,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 10,
                  }}
                >
                  <Text
                    style={{
                      color: isUploaded ? themeStyles.brandGreen : isDark ? '#090d16' : '#ffffff',
                    }}
                    className="text-xs font-bold"
                  >
                    {isUploaded ? 'Change' : 'Upload'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={{ backgroundColor: themeStyles.brandGreen }}
          className="py-4 rounded-2xl items-center justify-center mb-3"
          onPress={handleFinalSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color={isDark ? '#090d16' : '#ffffff'} />
          ) : (
            <Text
              style={{ color: isDark ? '#090d16' : '#ffffff' , letterSpacing: 0.7 }}
              className="font-bold text-sm uppercase"
            >
              Submit Application
            </Text>
          )}
        </TouchableOpacity>

        {/* Complete Later Option */}
        <TouchableOpacity
          style={{
            borderColor: themeStyles.cardBorder,
            borderWidth: 1,
            backgroundColor: themeStyles.cardBg,
          }}
          className="py-3.5 rounded-2xl items-center justify-center mb-10"
          onPress={async () => {
            const currentUser = await authService.getUser().catch(() => null);
            if (route.params?.onLogin && (currentUser || registeredUser?.id)) {
              route.params.onLogin(currentUser || registeredUser);
            } else {
              navigation.navigate('Login');
            }
          }}
        >
          <Text style={{ color: themeStyles.subText , letterSpacing: 0.6 }} className="font-semibold text-xs uppercase">
            I'll Upload Later • Go to Dashboard
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Upload Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View className="flex-1 justify-end bg-black/70 px-4 pb-8">
          <View
            style={{ backgroundColor: themeStyles.cardBg, borderColor: themeStyles.cardBorder, borderWidth: 1 }}
            className="rounded-3xl p-6"
          >
            <View className="flex-row justify-between items-center mb-4">
              <Text style={{ color: themeStyles.primaryText }} className="font-bold text-base">
                {activeDoc?.title}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close-circle" size={24} color={themeStyles.subText} />
              </TouchableOpacity>
            </View>

            {activeDoc?.requiresExpiry !== false ? (
              <>
                <Text style={{ color: themeStyles.subText }} className="text-xs mb-1.5 font-semibold uppercase">
                  Expiry Date (YYYY-MM-DD) *
                </Text>
                <TextInput
                  value={expiryDate}
                  onChangeText={setExpiryDate}
                  placeholder="e.g. 2028-05-31"
                  placeholderTextColor={themeStyles.subText}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                  style={{
                    backgroundColor: themeStyles.itemBg,
                    borderColor: themeStyles.itemBorder,
                    color: themeStyles.primaryText,
                    borderWidth: 1,
                  }}
                  className="rounded-2xl px-4 py-3 text-sm mb-4"
                />
              </>
            ) : (
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5',
                  borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#a7f3d0',
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 12,
                  marginBottom: 16,
                }}
              >
                <Text style={{ color: isDark ? '#34d399' : '#047857', fontSize: 12, fontWeight: '600', lineHeight: 17 }}>
                  📸 Please capture or select a clear, well-lit photo showing standard condition.
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={{ backgroundColor: themeStyles.brandGreen }}
              className="py-3.5 rounded-xl flex-row items-center justify-center mb-3"
              onPress={() => handlePick(true)}
            >
              <Ionicons name="camera-outline" size={18} color="#090d16" style={{ marginRight: 8 }} />
              <Text className="text-[#090d16] font-bold text-sm">Snap Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ borderColor: themeStyles.cardBorder, borderWidth: 1 }}
              className="py-3.5 rounded-xl flex-row items-center justify-center"
              onPress={() => handlePick(false)}
            >
              <Ionicons name="folder-open-outline" size={18} color={themeStyles.primaryText} style={{ marginRight: 8 }} />
              <Text style={{ color: themeStyles.primaryText }} className="font-semibold text-sm">
                Choose File from Phone
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
