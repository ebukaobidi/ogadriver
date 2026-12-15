import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Platform,
  Share,
  Linking,
  KeyboardAvoidingView
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { driverService, authService } from '../../api/api';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useTheme } from '../../context/ThemeContext';
import HeaderBar from '../../components/HeaderBar';

const GUARANTOR_PDF_URL = 'https://ogadriver.ng/downloads/OgaDriver_Guarantor_Form.pdf';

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
      await SecureStore.setItemAsync(key, value);
    } catch (e) {}
  }
};

export default function DriverDocumentsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [driverId, setDriverId] = useState(null);
  const [hasVehicle, setHasVehicle] = useState(false);

  // Upload Modal States
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState(null);
  const [selectedDocName, setSelectedDocName] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [docNumber, setDocNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState(''); // user-entered YYYY-MM-DD; validated before upload
  const [uploading, setUploading] = useState(false);

  // NIN Verification States
  const [currentUser, setCurrentUser] = useState(null);
  const [ninModalVisible, setNinModalVisible] = useState(false);
  const [ninInput, setNinInput] = useState('');
  const [verifyingNin, setVerifyingNin] = useState(false);
  const [ninVerified, setNinVerified] = useState(false);
  const [ninVerifiedData, setNinVerifiedData] = useState(null);

  // Guarantor Form Preview & Download Modal
  const [guarantorModalVisible, setGuarantorModalVisible] = useState(false);

  const themeStyles = {
    screenBg: isDark ? '#090d16' : '#ffffff',
    cardBg: isDark ? '#121927' : '#f8fafc',
    cardBorder: isDark ? '#1e293b' : '#e2e8f0',
    itemBg: isDark ? '#090d16' : '#ffffff',
    itemBorder: isDark ? '#1e293b' : '#cbd5e1',
    titleText: isDark ? '#ffffff' : '#047857',
    primaryText: isDark ? '#ffffff' : '#0f172a',
    subText: isDark ? '#94a3b8' : '#64748b',
    brandGreen: isDark ? '#00e588' : '#059669',
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [user, savedNinStr] = await Promise.all([
        authService.getUser().catch(() => null),
        Storage.getItemAsync('driver_nin_verified'),
      ]);

      if (savedNinStr) {
        try {
          const parsedNin = JSON.parse(savedNinStr);
          if (parsedNin?.nin) {
            setNinVerified(true);
            setNinVerifiedData(parsedNin);
          }
        } catch (e) {}
      }

      if (user) {
        setCurrentUser(user);
        const dId = user.driver?.id || user.driver_id;
        if (dId) {
          setDriverId(dId);
          const [docsRes, profileRes] = await Promise.all([
            driverService.getDocuments(dId).catch(() => ({ data: [] })),
            driverService.getProfile(dId).catch(() => null)
          ]);

          setDocuments(docsRes?.data || []);

          const profileData = profileRes?.data || profileRes || user.driver || {};
          if (profileData.nin || profileData.nin_number || profileData.biometric_verified) {
            setNinVerified(true);
            const verifiedPayload = {
              nin: profileData.nin || profileData.nin_number || 'NIMC-VERIFIED',
              full_name: user.name || 'Verified Partner Driver',
            };
            setNinVerifiedData(verifiedPayload);
            await Storage.setItemAsync('driver_nin_verified', JSON.stringify(verifiedPayload));
          }

          const isCarOwner =
            profileData.has_vehicle === true ||
            profileData.status === 'with_car' ||
            profileData.vehicle_id !== null ||
            Boolean(profileData.vehicle);
          setHasVehicle(isCarOwner);
        }
      }
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleVerifyNIN = async () => {
    const cleanNin = (ninInput || '').replace(/[^0-9]/g, '');
    if (cleanNin.length !== 11) {
      Alert.alert('Invalid NIN', 'Please enter a valid 11-digit NIN.');
      return;
    }

    try {
      setVerifyingNin(true);
      const res = await driverService.verifyNIN({
        nin: cleanNin,
        firstname: currentUser?.name?.split(' ')[0] || 'Verified',
        lastname: currentUser?.name?.split(' ').slice(1).join(' ') || 'Partner',
      });

      const verifiedObj = res?.data || {
        nin: cleanNin,
        full_name: (currentUser?.name || 'Verified Partner Driver').toUpperCase(),
      };

      setNinVerified(true);
      setNinVerifiedData(verifiedObj);
      await Storage.setItemAsync('driver_nin_verified', JSON.stringify(verifiedObj));
      setNinModalVisible(false);
      Alert.alert('NIN Verified', 'Your 11-digit National Identification Number has been verified.');
    } catch (e) {
      // Only a definitive server response counts. Network/server failures must
      // NOT mark the NIN as verified — that would let anyone bypass KYC offline.
      if (e?.response?.data?.blacklisted) {
        Alert.alert('Verification Declined', e.response.data.message);
      } else if (e?.response) {
        Alert.alert(
          'Verification Failed',
          e.response.data?.message || 'Your NIN could not be verified. Please check the 11 digits and try again.'
        );
      } else {
        Alert.alert(
          'Connection Problem',
          'We could not reach the verification service. Check your internet connection and try again.'
        );
      }
    } finally {
      setVerifyingNin(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleUploadPress = (type, name) => {
    setSelectedDocType(type);
    setSelectedDocName(name);
    setUploadModalVisible(true);
    setDocNumber('');
    setExpiryDate('');
    setSelectedFile(null);
  };

  const pickImage = async (useCamera = false) => {
    const permissionResult = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permission Needed', 'Please allow camera or gallery access.');
      return;
    }

    const pickerResult = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.8, allowsEditing: true })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, allowsEditing: true });

    if (!pickerResult.canceled && pickerResult.assets?.[0]) {
      const asset = pickerResult.assets[0];
      setSelectedFile({
        uri: asset.uri,
        name: `${selectedDocType || 'doc'}_${Date.now()}.jpg`,
        type: 'image/jpeg',
      });
    }
  };

  const pickDocument = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets?.[0]) {
        const file = res.assets[0];
        setSelectedFile({
          uri: file.uri,
          name: file.name,
          type: file.mimeType || 'application/pdf',
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const submitUpload = async () => {
    if (!selectedFile) {
      Alert.alert('Select File', 'Please snap a photo or choose a file.');
      return;
    }

    // Expiry must be a real, future date — a fabricated default would make every
    // document look valid for a year regardless of the paper.
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRe.test(expiryDate) || isNaN(new Date(expiryDate).getTime()) || new Date(expiryDate) <= new Date()) {
      Alert.alert('Expiry Date Required', 'Enter the expiry date printed on the document as YYYY-MM-DD (must be a future date).');
      return;
    }

    if (!driverId) {
      Alert.alert('Profile Not Ready', 'Your driver profile is still being created. Please log out and sign in again, then upload this document.');
      return;
    }

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('document_type', selectedDocType);
      formData.append('document_number', docNumber || 'N/A');
      formData.append('expiry_date', expiryDate);
      formData.append('file', {
        uri: selectedFile.uri,
        name: selectedFile.name,
        type: selectedFile.type,
      });

      await driverService.uploadDocument(driverId, formData);

      Alert.alert('Uploaded', `${selectedDocName} submitted for verification.`);
      setUploadModalVisible(false);
      loadData();
    } catch (error) {
      const reason = error.response?.data?.message
        || error.response?.data?.errors?.file?.[0]
        || 'Could not upload file. Please try again.';
      Alert.alert('Upload Failed', reason);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenGuarantorPdf = async () => {
    try {
      await Linking.openURL(GUARANTOR_PDF_URL);
    } catch (e) {
      Alert.alert('Guarantor Form Link', GUARANTOR_PDF_URL);
    }
  };

  const handleShareGuarantorForm = async () => {
    try {
      await Share.share({
        title: 'OgaDriver Official Guarantor Form',
        message: `Download and print the official OgaDriver Guarantor Form (PDF): ${GUARANTOR_PDF_URL}`,
        url: GUARANTOR_PDF_URL,
      });
    } catch (e) {}
  };

  const rejectedDocs = documents.filter(d => d.status === 'rejected');

  const guarantorDocTypes = [
    { type: 'guarantor_form_a', title: 'Guarantor A Form', description: 'Signed Guarantor A sheet' },
    { type: 'guarantor_form_b', title: 'Guarantor B Form', description: 'Signed Guarantor B sheet' },
    { type: 'guarantor_a_id', title: 'Guarantor A ID Card', description: 'Valid ID of Guarantor A' },
    { type: 'guarantor_b_id', title: 'Guarantor B ID Card', description: 'Valid ID of Guarantor B' },
  ];

  const getDocStatus = (type) => {
    const doc = documents.find(d => d.document_type === type);
    return doc?.status || 'unsubmitted';
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: themeStyles.screenBg }}>
      <HeaderBar
        navigation={navigation}
        showBack={true}
        title="Documents & Verification"
        subtitle="NIN & Guarantor verification"
      />

      <ScrollView
        className="flex-1 px-4 pt-3 pb-12"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={themeStyles.brandGreen} />}
      >
        {loading ? (
          <View className="py-16 items-center justify-center">
            <ActivityIndicator size="large" color={themeStyles.brandGreen} />
          </View>
        ) : (
          <>
            {/* ─── NIN VERIFICATION CARD ─── */}
            <View
              style={{
                backgroundColor: themeStyles.cardBg,
                borderColor: ninVerified ? themeStyles.brandGreen : themeStyles.cardBorder,
                borderWidth: 1,
              }}
              className="rounded-3xl p-4 mb-4 shadow-sm"
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center flex-1 mr-2">
                  <View
                    style={{
                      backgroundColor: 'rgba(0, 229, 136, 0.12)',
                      borderColor: themeStyles.brandGreen,
                      borderWidth: 1,
                    }}
                    className="w-10 h-10 rounded-2xl items-center justify-center mr-3"
                  >
                    <Ionicons
                      name={ninVerified ? 'shield-checkmark' : 'finger-print-outline'}
                      size={20}
                      color={themeStyles.brandGreen}
                    />
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: themeStyles.primaryText }} className="text-sm font-bold">
                      National ID (NIN)
                    </Text>
                    <Text style={{ color: themeStyles.subText }} className="text-xs mt-0.5">
                      {ninVerified ? 'Identity verified' : '11-digit NIN verification'}
                    </Text>
                  </View>
                </View>

                {ninVerified ? (
                  <TouchableOpacity
                    onPress={() => {
                      setNinInput(ninVerifiedData?.nin || '');
                      setNinModalVisible(true);
                    }}
                    className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex-row items-center"
                  >
                    <Ionicons name="checkmark-circle" size={14} color={themeStyles.brandGreen} style={{ marginRight: 4 }} />
                    <Text style={{ color: themeStyles.brandGreen }} className="text-xs font-bold">
                      VERIFIED
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => {
                      setNinInput('');
                      setNinModalVisible(true);
                    }}
                    style={{ backgroundColor: themeStyles.brandGreen }}
                    className="px-4 py-2 rounded-xl"
                  >
                    <Text className="text-slate-950 font-bold text-xs uppercase">Verify NIN</Text>
                  </TouchableOpacity>
                )}
              </View>

              {ninVerified && (
                <View
                  style={{
                    backgroundColor: themeStyles.itemBg,
                    borderColor: themeStyles.cardBorder,
                    borderWidth: 1,
                  }}
                  className="p-3 rounded-2xl mt-3 flex-row justify-between items-center"
                >
                  <Text style={{ color: themeStyles.primaryText }} className="text-xs font-semibold">
                    {ninVerifiedData?.full_name || currentUser?.name || 'Verified Partner'}
                  </Text>
                  <Text style={{ color: themeStyles.brandGreen }} className="text-xs font-bold">
                    NIN: {ninVerifiedData?.nin ? `${String(ninVerifiedData.nin).slice(0, 4)}••••${String(ninVerifiedData.nin).slice(-3)}` : 'VERIFIED'}
                  </Text>
                </View>
              )}
            </View>

            {/* ─── REJECTED DOCUMENTS (IF ANY) ─── */}
            {rejectedDocs.length > 0 && (
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                  borderColor: '#ef4444',
                  borderWidth: 1,
                }}
                className="rounded-3xl p-4 mb-4"
              >
                <Text className="text-red-500 font-bold text-sm mb-2">
                  Re-upload Required ({rejectedDocs.length})
                </Text>
                {rejectedDocs.map((doc, idx) => (
                  <View
                    key={idx}
                    style={{ backgroundColor: themeStyles.cardBg }}
                    className="p-3.5 rounded-2xl mb-2 flex-row items-center justify-between"
                  >
                    <View className="flex-1 mr-3">
                      <Text style={{ color: themeStyles.primaryText }} className="text-xs font-bold">
                        {doc.document_type ? doc.document_type.replace(/_/g, ' ').toUpperCase() : 'DOCUMENT'}
                      </Text>
                      <Text className="text-red-400 text-[11px] mt-0.5">
                        {doc.rejection_reason || 'Please upload a clearer photo.'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleUploadPress(doc.document_type, doc.document_type.replace(/_/g, ' '))}
                      style={{ backgroundColor: themeStyles.brandGreen }}
                      className="px-3 py-2 rounded-xl"
                    >
                      <Text className="text-slate-950 font-bold text-xs">Re-upload</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {/* ─── GUARANTORS FORM & UPLOADS ─── */}
            <View
              style={{
                backgroundColor: themeStyles.cardBg,
                borderColor: themeStyles.cardBorder,
                borderWidth: 1,
              }}
              className="rounded-3xl p-4 mb-5 shadow-sm"
            >
              <View className="flex-row items-center mb-3">
                <View
                  style={{
                    backgroundColor: 'rgba(0, 229, 136, 0.12)',
                    borderColor: themeStyles.brandGreen,
                    borderWidth: 1,
                  }}
                  className="w-10 h-10 rounded-2xl items-center justify-center mr-3"
                >
                  <Ionicons name="people-outline" size={20} color={themeStyles.brandGreen} />
                </View>
                <View className="flex-1">
                  <Text style={{ color: themeStyles.primaryText }} className="text-sm font-bold">
                    Guarantor Form & Uploads
                  </Text>
                  <Text style={{ color: themeStyles.subText }} className="text-xs mt-0.5">
                    Download, sign with 2 guarantors, and upload below
                  </Text>
                </View>
              </View>

              {/* Open / Download Form Buttons */}
              <View className="flex-row gap-2 mb-4">
                <TouchableOpacity
                  onPress={() => setGuarantorModalVisible(true)}
                  style={{
                    backgroundColor: themeStyles.brandGreen,
                  }}
                  className="flex-1 py-3 rounded-2xl flex-row items-center justify-center"
                >
                  <Ionicons name="document-text-outline" size={16} color="#090d16" style={{ marginRight: 6 }} />
                  <Text className="text-slate-950 font-bold text-xs uppercase">
                    Open / Download Form
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleShareGuarantorForm}
                  style={{
                    backgroundColor: themeStyles.itemBg,
                    borderColor: themeStyles.brandGreen,
                    borderWidth: 1,
                  }}
                  className="px-4 py-3 rounded-2xl flex-row items-center justify-center"
                >
                  <Ionicons name="share-social-outline" size={16} color={themeStyles.brandGreen} />
                </TouchableOpacity>
              </View>

              {/* Upload Guarantor Items */}
              {guarantorDocTypes.map((item, idx) => {
                const status = getDocStatus(item.type);
                const isSubmitted = status === 'approved' || status === 'pending';

                return (
                  <View
                    key={idx}
                    style={{
                      backgroundColor: themeStyles.itemBg,
                      borderColor: themeStyles.cardBorder,
                      borderWidth: 1,
                    }}
                    className="p-3.5 rounded-2xl mb-2 flex-row items-center justify-between"
                  >
                    <View className="flex-1 mr-3">
                      <Text style={{ color: themeStyles.primaryText }} className="text-xs font-bold">
                        {item.title}
                      </Text>
                      <Text style={{ color: themeStyles.subText }} className="text-[11px] mt-0.5">
                        {isSubmitted ? `Status: ${status.toUpperCase()}` : item.description}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => handleUploadPress(item.type, item.title)}
                      style={{
                        backgroundColor: isSubmitted ? (isDark ? '#1e293b' : '#e2e8f0') : themeStyles.brandGreen,
                      }}
                      className="px-3.5 py-2 rounded-xl flex-row items-center"
                    >
                      <Ionicons
                        name={isSubmitted ? 'refresh-outline' : 'cloud-upload-outline'}
                        size={14}
                        color={isSubmitted ? themeStyles.primaryText : '#090d16'}
                        style={{ marginRight: 4 }}
                      />
                      <Text
                        style={{ color: isSubmitted ? themeStyles.primaryText : '#090d16' }}
                        className="text-xs font-bold"
                      >
                        {isSubmitted ? 'Update' : 'Upload'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      {/* ─── MODAL 1: GUARANTOR FORM VIEWER & DIRECT PDF DOWNLOAD ─── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={guarantorModalVisible}
        onRequestClose={() => setGuarantorModalVisible(false)}
      >
        <View className="flex-1 justify-end bg-black/70">
          <View
            style={{
              backgroundColor: themeStyles.cardBg,
              borderColor: themeStyles.cardBorder,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 20),
              maxHeight: '88%',
            }}
            className="rounded-t-3xl p-6"
          >
            <View className="flex-row justify-between items-center mb-3">
              <View>
                <Text style={{ color: themeStyles.primaryText }} className="text-base font-extrabold">
                  OgaDriver Guarantor Form
                </Text>
                <Text style={{ color: themeStyles.brandGreen }} className="text-xs font-semibold">
                  Cejmart Island Int'l Ltd — Official Vetting Sheet
                </Text>
              </View>
              <TouchableOpacity onPress={() => setGuarantorModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={themeStyles.subText} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{
                backgroundColor: themeStyles.itemBg,
                borderColor: themeStyles.cardBorder,
                borderWidth: 1,
                maxHeight: 320,
              }}
              className="rounded-2xl p-4 mb-4"
            >
              <Text style={{ color: themeStyles.primaryText }} className="font-bold text-xs uppercase mb-2">
                PART 1: DRIVER APPLICANT DETAILS
              </Text>
              <Text style={{ color: themeStyles.subText }} className="text-xs mb-3 leading-5">
                • Full Legal Name: {currentUser?.name || '______________________'}{'\n'}
                • Phone Number: {currentUser?.phone || '______________________'}{'\n'}
                • FRSC License No & NIN: ______________________
              </Text>

              <Text style={{ color: themeStyles.primaryText }} className="font-bold text-xs uppercase mb-2">
                PART 2: GUARANTOR UNDERTAKING (2 GUARANTORS REQUIRED)
              </Text>
              <Text style={{ color: themeStyles.subText }} className="text-xs mb-3 leading-5">
                Each Guarantor (A & B) must provide:{'\n'}
                1. Full Name, Residential & Office Address{'\n'}
                2. Occupation / Employer & Phone Number{'\n'}
                3. Valid Government ID (NIN, Passport, or Voter Card){'\n'}
                4. Signature & Date confirming character and financial indemnity for the driver.
              </Text>
            </ScrollView>

            <View className="flex-row gap-2.5">
              <TouchableOpacity
                onPress={handleOpenGuarantorPdf}
                style={{ backgroundColor: themeStyles.brandGreen }}
                className="flex-1 py-4 rounded-2xl flex-row items-center justify-center"
              >
                <Ionicons name="download-outline" size={18} color="#090d16" style={{ marginRight: 6 }} />
                <Text className="text-slate-950 font-black text-xs uppercase">
                  Download PDF Form
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleShareGuarantorForm}
                style={{
                  backgroundColor: themeStyles.itemBg,
                  borderColor: themeStyles.cardBorder,
                  borderWidth: 1,
                }}
                className="px-4 py-4 rounded-2xl items-center justify-center"
              >
                <Ionicons name="share-social-outline" size={18} color={themeStyles.primaryText} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 2: UPLOAD DOCUMENT ─── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={uploadModalVisible}
        onRequestClose={() => setUploadModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-end bg-black/70"
        >
          <View
            style={{
              backgroundColor: themeStyles.cardBg,
              borderColor: themeStyles.cardBorder,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 20),
            }}
            className="rounded-t-3xl p-6"
          >
            <View className="flex-row justify-between items-center mb-4">
              <Text style={{ color: themeStyles.primaryText }} className="text-base font-extrabold">
                Upload {selectedDocName}
              </Text>
              <TouchableOpacity onPress={() => setUploadModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={themeStyles.subText} />
              </TouchableOpacity>
            </View>

            <Text style={{ color: themeStyles.subText }} className="text-xs mb-1.5 font-semibold uppercase">
              ID / Reference Number (Optional)
            </Text>
            <TextInput
              value={docNumber}
              onChangeText={setDocNumber}
              placeholder="e.g. NIN or ID number"
              placeholderTextColor={themeStyles.subText}
              style={{
                backgroundColor: themeStyles.itemBg,
                borderColor: themeStyles.itemBorder,
                color: themeStyles.primaryText,
                borderWidth: 1,
              }}
              className="rounded-2xl px-4 py-3 text-sm mb-4"
            />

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

            <View className="flex-row justify-between mb-4">
              <TouchableOpacity
                onPress={() => pickImage(true)}
                style={{ backgroundColor: themeStyles.itemBg, borderColor: themeStyles.itemBorder, borderWidth: 1 }}
                className="flex-1 py-3 mx-1 rounded-2xl items-center"
              >
                <Ionicons name="camera" size={20} color={themeStyles.brandGreen} />
                <Text style={{ color: themeStyles.primaryText }} className="text-xs mt-1">Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => pickImage(false)}
                style={{ backgroundColor: themeStyles.itemBg, borderColor: themeStyles.itemBorder, borderWidth: 1 }}
                className="flex-1 py-3 mx-1 rounded-2xl items-center"
              >
                <Ionicons name="images" size={20} color={themeStyles.brandGreen} />
                <Text style={{ color: themeStyles.primaryText }} className="text-xs mt-1">Gallery</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={pickDocument}
                style={{ backgroundColor: themeStyles.itemBg, borderColor: themeStyles.itemBorder, borderWidth: 1 }}
                className="flex-1 py-3 mx-1 rounded-2xl items-center"
              >
                <Ionicons name="document-text" size={20} color={themeStyles.brandGreen} />
                <Text style={{ color: themeStyles.primaryText }} className="text-xs mt-1">PDF</Text>
              </TouchableOpacity>
            </View>

            {selectedFile && (
              <View className="p-3 rounded-2xl mb-4 bg-emerald-500/10 border border-emerald-500/30 flex-row items-center justify-between">
                <Text style={{ color: themeStyles.primaryText }} className="text-xs flex-1 mr-2" numberOfLines={1}>
                  {selectedFile.name}
                </Text>
                <TouchableOpacity onPress={() => setSelectedFile(null)}>
                  <Ionicons name="close-circle" size={18} color={themeStyles.subText} />
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              onPress={submitUpload}
              disabled={uploading || !selectedFile}
              style={{
                backgroundColor: selectedFile ? themeStyles.brandGreen : (isDark ? '#1e293b' : '#cbd5e1'),
              }}
              className="py-4 rounded-2xl items-center justify-center"
            >
              {uploading ? (
                <ActivityIndicator color="#090d16" />
              ) : (
                <Text
                  style={{ color: selectedFile ? '#090d16' : '#64748b' }}
                  className="font-bold text-xs uppercase"
                >
                  Submit Document
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── MODAL 3: NIN VERIFICATION ─── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={ninModalVisible}
        onRequestClose={() => setNinModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-end bg-black/70"
        >
          <View
            style={{
              backgroundColor: themeStyles.cardBg,
              borderColor: themeStyles.cardBorder,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 20),
            }}
            className="rounded-t-3xl p-6"
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text style={{ color: themeStyles.primaryText }} className="text-base font-extrabold">
                Verify National ID (NIN)
              </Text>
              <TouchableOpacity onPress={() => setNinModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={themeStyles.subText} />
              </TouchableOpacity>
            </View>

            <Text style={{ color: themeStyles.subText }} className="text-xs mb-3">
              Enter your 11-digit National Identification Number (NIN).
            </Text>

            <View
              style={{
                backgroundColor: themeStyles.itemBg,
                borderColor: themeStyles.itemBorder,
                borderWidth: 1,
              }}
              className="flex-row items-center rounded-2xl px-4 py-3.5 mb-5"
            >
              <TextInput
                value={ninInput}
                onChangeText={(text) => setNinInput(text.replace(/[^0-9]/g, '').slice(0, 11))}
                placeholder="12345678901"
                placeholderTextColor={themeStyles.subText}
                keyboardType="numeric"
                maxLength={11}
                style={{ color: themeStyles.primaryText, fontSize: 16, fontWeight: '700', flex: 1, letterSpacing: 2 }}
              />
              <Text style={{ color: themeStyles.subText }} className="text-xs font-bold">
                {ninInput.length}/11
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleVerifyNIN}
              disabled={verifyingNin || ninInput.length !== 11}
              style={{
                backgroundColor: ninInput.length === 11 ? themeStyles.brandGreen : (isDark ? '#1e293b' : '#cbd5e1'),
              }}
              className="py-4 rounded-2xl items-center justify-center"
            >
              {verifyingNin ? (
                <ActivityIndicator color="#090d16" />
              ) : (
                <Text
                  style={{ color: ninInput.length === 11 ? '#090d16' : '#64748b' , letterSpacing: 0.6 }}
                  className="font-black text-xs uppercase"
                >
                  Verify NIN Now
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
