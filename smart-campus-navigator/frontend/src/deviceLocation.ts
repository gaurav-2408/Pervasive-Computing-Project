import { campusGpsLimitMeters, freshFix, gpsFix } from './navigationMath';

export const locationWaitMs = 25000;

export function deviceLocationProblem() {
  if (!window.isSecureContext) return 'Location needs a secure connection. On a phone, open the app at its HTTPS address. On this computer, localhost and 127.0.0.1 also work.';
  const doc = document as Document & {
    permissionsPolicy?: { allowsFeature: (name: string) => boolean };
    featurePolicy?: { allowsFeature: (name: string) => boolean };
  };
  const policy = doc.permissionsPolicy ?? doc.featurePolicy;
  if (policy && !policy.allowsFeature('geolocation')) return 'This app window blocks location access. Open the same address directly in your browser and allow Location for this site.';
  if (!navigator.geolocation) return 'Device location is unavailable in this browser. Open the app in a browser with location access.';
  return '';
}

export function locationErrorMessage(code: number) {
  if (code === 1) return 'Location permission was denied. Set Location to Allow in this site’s browser permissions. Also check that device location services are on and your browser can use them.';
  if (code === 2) return 'Your device could not determine its position. Check device location services and try near a window or outdoors.';
  return 'Location timed out. Check the browser’s location prompt and device location settings, then try again.';
}

/** Keep the precise watch active while a slower device tries its network-based location provider. */
export function watchDeviceLocation(onPosition: PositionCallback, onError: (code: number) => void) {
  const geo = navigator.geolocation;
  let active = true;
  let watchId: number | undefined;
  let bestAccuracy = Infinity;
  let fallbackRequested = false;

  function tryNetworkLocation() {
    if (!active || bestAccuracy <= campusGpsLimitMeters || fallbackRequested || !geo.getCurrentPosition) return;
    fallbackRequested = true;
    try {
      geo.getCurrentPosition(position => {
        const fix = gpsFix(position);
        if (active && fix.accuracy < bestAccuracy && freshFix(fix)) onPosition(position);
      }, () => {}, { enableHighAccuracy: false, maximumAge: 10000, timeout: 10000 });
    } catch { /* The precise watch can still deliver a position. */ }
  }

  const fallback = window.setTimeout(tryNetworkLocation, 4000);
  try {
    watchId = geo.watchPosition(position => {
      if (!active) return;
      const fix = gpsFix(position);
      if (freshFix(fix)) {
        bestAccuracy = Math.min(bestAccuracy, fix.accuracy);
        if (bestAccuracy <= campusGpsLimitMeters) window.clearTimeout(fallback);
      }
      onPosition(position);
    }, error => {
      if (!active) return;
      if (error.code !== 1) tryNetworkLocation();
      onError(error.code);
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  } catch (error) {
    onError(error instanceof DOMException && error.name === 'SecurityError' ? 1 : 2);
  }
  return () => {
    if (!active) return;
    active = false;
    window.clearTimeout(fallback);
    if (watchId !== undefined) geo.clearWatch(watchId);
  };
}
