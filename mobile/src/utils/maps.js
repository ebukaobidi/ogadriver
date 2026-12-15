export const PRODUCTION_GOOGLE_MAPS_KEY = 'AIzaSyBP9tHyIKJBMUaFqNjqadXzG9iYHqS9uY0';

/**
 * Returns true so native and web screens use Google Maps directly.
 * Google Maps is configured with API key AIzaSyBP9tHyIKJBMUaFqNjqadXzG9iYHqS9uY0 in AndroidManifest.xml and app.json.
 */
export const isGoogleMapsConfigured = () => {
  return true;
};

