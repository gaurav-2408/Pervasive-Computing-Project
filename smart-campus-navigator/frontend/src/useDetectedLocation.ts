import { useEffect, useRef, useState } from 'react';
import { deviceLocationProblem, locationErrorMessage, locationWaitMs, watchDeviceLocation } from './deviceLocation';
import { freshFix, gpsFix, usableFix } from './navigationMath';
import type { GPSFix } from './types';

type Detection =
  | { status: 'locating'; fix: GPSFix | null; message: string }
  | { status: 'ready' | 'approximate'; fix: GPSFix }
  | { status: 'error'; message: string };

export function useDetectedLocation() {
  const [detection, setDetection] = useState<Detection | null>(null);
  const cancel = useRef(() => {});
  useEffect(() => () => cancel.current(), []);

  function chooseManual() {
    cancel.current();
    setDetection(null);
  }

  function detect() {
    cancel.current();
    const problem = deviceLocationProblem();
    if (problem) {
      setDetection({ status: 'error', message: problem });
      return;
    }

    let active = true;
    let best: GPSFix | null = null;
    let lastError = 3;
    let stopWatching = () => {};
    function finish(result: Detection) {
      if (!active) return;
      cancel.current();
      setDetection(result);
    }
    const deadline = window.setTimeout(() => {
      finish(best ? { status: 'approximate', fix: best } : { status: 'error', message: locationErrorMessage(lastError) });
    }, locationWaitMs);
    cancel.current = () => {
      active = false;
      window.clearTimeout(deadline);
      stopWatching();
    };
    setDetection({ status: 'locating', fix: null, message: 'Allow location for this site if asked. Looking for your device’s position…' });
    stopWatching = watchDeviceLocation(position => {
      if (!active) return;
      const fix = gpsFix(position);
      if (!freshFix(fix)) return;
      if (usableFix(fix)) {
        finish({ status: 'ready', fix });
      } else if (!best || fix.accuracy <= best.accuracy) {
        best = fix;
        setDetection({ status: 'locating', fix, message: 'Looking for a more precise reading…' });
      }
    }, code => {
      if (!active) return;
      lastError = code;
      if (code === 1) finish({ status: 'error', message: locationErrorMessage(code) });
      else if (!best) setDetection({ status: 'locating', fix: null, message: code === 2
        ? 'Waiting for a location signal. Check device location services or move near a window.'
        : 'Still waiting for your device. Check the browser’s location prompt.' });
    });
    if (!active) stopWatching();
  }

  return { detection, chooseManual, detect };
}
