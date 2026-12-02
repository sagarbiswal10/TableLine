import { useEffect, useState } from 'react';
import { getSyncedNowMs, syncServerClockOffset } from '../services/orderService';
import {
  calculateCountdownState,
  toEpochMs,
  type CountdownState,
  type TimestampLike,
} from '../utils/orderLifecycle';

// Single shared 1-second ticker so multiple visible order timers never spawn N intervals.
const tickListeners = new Set<() => void>();
let sharedTickerId: number | null = null;

function subscribeToSharedTicker(listener: () => void): () => void {
  tickListeners.add(listener);
  if (sharedTickerId === null && typeof window !== 'undefined') {
    sharedTickerId = window.setInterval(() => {
      for (const cb of tickListeners) {
        cb();
      }
    }, 1000);
  }
  return () => {
    tickListeners.delete(listener);
    if (tickListeners.size === 0 && sharedTickerId !== null && typeof window !== 'undefined') {
      window.clearInterval(sharedTickerId);
      sharedTickerId = null;
    }
  };
}

/**
 * Reusable live countdown hook derived strictly from Firestore's estimatedReadyAt
 * and server-aligned current time. Automatically clears when disabled or unmounted.
 */
export function usePreparationTimer(
  estimatedReadyAt: TimestampLike,
  enabled: boolean = true
): CountdownState {
  const estimatedMs = toEpochMs(estimatedReadyAt);

  const [nowMs, setNowMs] = useState<number>(() => getSyncedNowMs());

  useEffect(() => {
    if (!enabled || estimatedMs === null) return;

    void syncServerClockOffset().then(() => {
      setNowMs(getSyncedNowMs());
    });

    setNowMs(getSyncedNowMs());
    return subscribeToSharedTicker(() => {
      setNowMs(getSyncedNowMs());
    });
  }, [enabled, estimatedMs]);

  if (!enabled || estimatedMs === null) {
    return {
      remainingSeconds: 0,
      formattedTime: '00:00',
      isExpired: false,
      urgency: 'normal',
      statusLabel: '',
    };
  }

  return calculateCountdownState(estimatedMs, nowMs);
}
