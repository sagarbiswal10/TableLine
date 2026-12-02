import { useCallback, useState } from 'react';
import { AppServiceError } from '../lib/firestoreError';
import {
  saveBusinessHours,
  saveGeneralSettings,
  saveNotificationSettings,
  saveOrderingSettings,
  setManualStatusOverride,
  setOrderingPaused,
  type SettingsActor,
} from '../services/settingsService';
import type {
  GeneralSettingsInput,
  ManualStatusOverride,
  NotificationSettings,
  OrderingSettings,
  WeeklyBusinessHours,
} from '../types/models';
import { mapFirebaseError } from '../utils/errorMapper';
import { useAuth } from './useAuth';
import { useCurrentStaff } from './useCurrentStaff';

function extractUserErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AppServiceError) {
    return error.userMessage;
  }
  return mapFirebaseError(error, fallback).message;
}

export function useRestaurantSettings() {
  const { user, activeRestaurant, refreshMemberships } = useAuth();
  const { staff, role } = useCurrentStaff();
  const [saving, setSaving] = useState(false);

  const getActor = useCallback((): SettingsActor => {
    if (!user || !role) {
      throw new AppServiceError('unauthenticated', 'You must be signed in to update settings.');
    }
    return {
      uid: user.uid,
      name: staff?.name || user.displayName || user.email?.split('@')[0] || 'Admin',
      role,
    };
  }, [user, staff?.name, role]);

  const saveGeneral = useCallback(
    async (input: GeneralSettingsInput) => {
      if (!activeRestaurant) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        const result = await saveGeneralSettings(activeRestaurant, getActor(), input);
        if (result.slugChanged) {
          await refreshMemberships(activeRestaurant.restaurantId);
        }
        return result;
      } catch (err) {
        throw new Error(extractUserErrorMessage(err, 'Unable to save general settings.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor, refreshMemberships]
  );

  const saveHours = useCallback(
    async (
      hours: WeeklyBusinessHours,
      override: ManualStatusOverride,
      overrideReason: string = ''
    ) => {
      if (!activeRestaurant) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        await saveBusinessHours(activeRestaurant, getActor(), hours, override, overrideReason);
      } catch (err) {
        throw new Error(extractUserErrorMessage(err, 'Unable to save business hours.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const saveOrdering = useCallback(
    async (settings: OrderingSettings) => {
      if (!activeRestaurant) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        await saveOrderingSettings(activeRestaurant, getActor(), settings);
      } catch (err) {
        throw new Error(extractUserErrorMessage(err, 'Unable to save ordering settings.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const toggleOrderingPaused = useCallback(
    async (paused: boolean, reason: string = '') => {
      if (!activeRestaurant) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        await setOrderingPaused(activeRestaurant, getActor(), paused, reason);
      } catch (err) {
        throw new Error(
          extractUserErrorMessage(
            err,
            paused ? 'Unable to pause ordering right now.' : 'Unable to resume ordering right now.'
          )
        );
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const setStatusOverride = useCallback(
    async (override: ManualStatusOverride, reason: string = '') => {
      if (!activeRestaurant) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        await setManualStatusOverride(activeRestaurant, getActor(), override, reason);
      } catch (err) {
        throw new Error(
          extractUserErrorMessage(err, 'Unable to update restaurant operating status.')
        );
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const saveNotifications = useCallback(
    async (settings: NotificationSettings) => {
      if (!activeRestaurant) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        await saveNotificationSettings(activeRestaurant, settings);
      } catch (err) {
        throw new Error(extractUserErrorMessage(err, 'Unable to save notification preferences.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant]
  );

  return {
    restaurant: activeRestaurant,
    saving,
    saveGeneral,
    saveHours,
    saveOrdering,
    toggleOrderingPaused,
    setStatusOverride,
    saveNotifications,
  };
}
