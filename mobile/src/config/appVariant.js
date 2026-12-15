import Constants from 'expo-constants';

const pkg = (Constants?.expoConfig?.android?.package || Constants?.manifest?.android?.package || '').toLowerCase();
const detectedVariant = pkg.includes('hirer') || pkg.includes('ride')
  ? 'hirer'
  : (pkg.includes('partner') || pkg.includes('driver') ? 'driver' : 'hirer');

export const APP_VARIANT = detectedVariant;
export default APP_VARIANT;
