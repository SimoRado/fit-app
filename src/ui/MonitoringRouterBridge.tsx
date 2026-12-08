import { useEffect } from 'react';
import { useNavigationContainerRef, usePathname, useSegments } from 'expo-router';
import { updateSentryRouter } from '../core/sentryRouterCompat';

export function MonitoringRouterBridge() {
  const ref = useNavigationContainerRef();
  const pathname = usePathname();
  const segments = useSegments();
  useEffect(() => { updateSentryRouter(ref, pathname, segments); }, [ref, pathname, segments]);
  return null;
}
