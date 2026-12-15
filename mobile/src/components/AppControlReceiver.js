import React, { useState, useEffect } from 'react';
import { View, Text, Modal, TouchableOpacity, Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import api from '../api/api';
import { APP_VARIANT } from '../config/appVariant';

// Safely read version with full fallbacks for standalone/bare APKs
const CURRENT_VERSION = (typeof Constants !== 'undefined' && Constants && (Constants.expoConfig?.version || Constants.manifest?.version || Constants.manifest2?.extra?.expoClient?.version)) || '1.0.0';

export default function AppControlReceiver({ children }) {
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [updateInfo, setUpdateInfo] = useState({
    title: 'Update Available',
    message: 'A newer version of OgaDriver is available with performance improvements and bug fixes.',
    isForced: false,
    updateUrl: 'https://ogadriver.ng/download/hirer',
  });

  useEffect(() => {
    let isMounted = true;
    const checkAppConfig = async () => {
      try {
        const res = await api.get('/app-config', { timeout: 3000 });
        const config = res?.data?.data || res?.data || {};

        if (!isMounted) return;

        const isDriver = (APP_VARIANT || '').toLowerCase() === 'driver';
        const downloadUrl = isDriver 
          ? 'https://ogadriver.ng/download/partner' 
          : 'https://ogadriver.ng/download/hirer';

        // Check Maintenance Mode
        if (config.maintenance_mode) {
          setUpdateInfo({
            title: 'Under Maintenance',
            message: config.maintenance_message || 'We are performing scheduled maintenance. Please check back shortly.',
            isForced: true,
            updateUrl: null,
          });
          setUpdateModalVisible(true);
          return;
        }

        // Check Minimum Version & Force Update
        if (config.force_update && config.min_version) {
          if (compareVersions(CURRENT_VERSION, config.min_version) < 0) {
            setUpdateInfo({
              title: 'App Update Required',
              message: config.force_update_message || 'A required update is available to continue using OgaDriver.',
              isForced: true,
              updateUrl: downloadUrl,
            });
            setUpdateModalVisible(true);
            return;
          }
        }

        // Gentle Optional Update notice
        if (config.latest_version && compareVersions(CURRENT_VERSION, config.latest_version) < 0) {
          setUpdateInfo({
            title: 'New Version Available',
            message: `Version ${config.latest_version} is now available with new features and updates.`,
            isForced: false,
            updateUrl: downloadUrl,
          });
          // Only show once or keep optional
        }
      } catch (err) {
        // Silently allow user to continue offline
      }
    };

    checkAppConfig();
    return () => { isMounted = false; };
  }, []);

  const compareVersions = (v1, v2) => {
    const parts1 = String(v1).split('.').map(n => parseInt(n, 10) || 0);
    const parts2 = String(v2).split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;
      if (p1 < p2) return -1;
      if (p1 > p2) return 1;
    }
    return 0;
  };

  const handleUpdate = () => {
    if (updateInfo.updateUrl) {
      Linking.openURL(updateInfo.updateUrl).catch(() => {});
    }
  };

  return (
    <>
      {children}
      <Modal
        visible={updateModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!updateInfo.isForced) setUpdateModalVisible(false);
        }}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={{ width: '100%', maxWidth: 360, backgroundColor: '#0f172a', borderRadius: 20, padding: 24, borderWidth: 1, borderColor: '#1e293b' }}>
            <Text style={{ color: '#ffffff', fontSize: 18, fontWeight: 'bold', marginBottom: 8, textAlign: 'center' }}>
              {updateInfo.title}
            </Text>
            <Text style={{ color: '#94a3b8', fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 20 }}>
              {updateInfo.message}
            </Text>
            {updateInfo.updateUrl && (
              <TouchableOpacity
                onPress={handleUpdate}
                style={{ backgroundColor: '#10b981', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginBottom: updateInfo.isForced ? 0 : 10 }}
              >
                <Text style={{ color: '#090d16', fontWeight: 'bold', fontSize: 14, textTransform: 'uppercase' }}>
                  Update App Now
                </Text>
              </TouchableOpacity>
            )}
            {!updateInfo.isForced && (
              <TouchableOpacity
                onPress={() => setUpdateModalVisible(false)}
                style={{ paddingVertical: 10, alignItems: 'center' }}
              >
                <Text style={{ color: '#64748b', fontSize: 13 }}>Remind Me Later</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}
