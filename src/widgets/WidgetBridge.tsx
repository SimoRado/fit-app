import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useApp, usePersonalization } from '../state/app';
import { useSubscription } from '../state/subscriptions';
import { dayKey } from '../core/date';
import { activateWidgetAccount, invalidateWidgetAccount, retryWidgetInitialization, scheduleWidgetPublish } from './publisher';
import { widgetDiagnostic } from './diagnostics';

/** Mounted only after Clerk selects the local account; no widget needs app hooks. */
export function WidgetBridge({ userId }: { userId: string }) {
  const { ready, profile, language, revision, legalAccepted, ageRejected } = useApp();
  const { style, appearance } = usePersonalization();
  const subscription = useSubscription();
  const [clock, setClock] = useState(() => `${dayKey()}|${new Date().getTimezoneOffset()}`);
  const allowed = ready && !!profile && legalAccepted && !ageRejected;
  useEffect(() => {
    if (allowed) activateWidgetAccount(userId);
    else void invalidateWidgetAccount(userId).catch(() => widgetDiagnostic('all', 'cleanup-failed'));
    return () => { void invalidateWidgetAccount(userId).catch(() => widgetDiagnostic('all', 'cleanup-failed')); };
  }, [userId, allowed]);
  useEffect(() => {
    if (!allowed || !profile) return;
    const context = { userId, profileId: profile.id, language, style, appearance, isPremium: subscription.ready && subscription.isPremium };
    scheduleWidgetPublish(context);
  }, [allowed, profile, userId, language, style, appearance, subscription.ready, subscription.isPremium, revision, clock]);
  useEffect(() => {
    if (!allowed || !profile) return;
    const checkClock = () => {
      retryWidgetInitialization();
      const nextClock = `${dayKey()}|${new Date().getTimezoneOffset()}`;
      if (nextClock !== clock) setClock(nextClock);
      else scheduleWidgetPublish({ userId, profileId: profile.id, language, style, appearance, isPremium: subscription.ready && subscription.isPremium });
    };
    const listener = AppState.addEventListener('change', state => { if (state === 'active') checkClock(); });
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    const timer = setTimeout(checkClock, next.getTime() - now.getTime() + 1000);
    return () => { listener.remove(); clearTimeout(timer); };
  }, [allowed, profile, userId, language, style, appearance, subscription.ready, subscription.isPremium, revision, clock]);
  return null;
}
