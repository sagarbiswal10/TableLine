import { useCallback, useState } from 'react';
import {
  updateRestaurantProfile,
  updateRestaurantPublication,
} from '../services/restaurantService';
import type { UpdateRestaurantProfileInput } from '../types/models';
import { mapFirebaseError } from '../utils/errorMapper';
import { useAuth } from './useAuth';
import { useActiveRestaurant } from './useActiveRestaurant';

export function useRestaurant() {
  const { user, refreshActiveRestaurant, refreshMemberships } = useAuth();
  const active = useActiveRestaurant();
  const [saving, setSaving] = useState(false);

  const togglePublished = useCallback(
    async (nextPublished: boolean) => {
      if (!active.restaurant) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        await updateRestaurantPublication(
          active.restaurant.restaurantId,
          active.restaurant.slug,
          nextPublished
        );
        await refreshActiveRestaurant();
      } catch (err) {
        const mapped = mapFirebaseError(err, 'Could not update restaurant visibility.');
        throw new Error(mapped.message);
      } finally {
        setSaving(false);
      }
    },
    [active.restaurant, refreshActiveRestaurant]
  );

  const saveProfile = useCallback(
    async (input: UpdateRestaurantProfileInput) => {
      if (!active.restaurant || !user) {
        throw new Error('No active restaurant selected.');
      }
      setSaving(true);
      try {
        await updateRestaurantProfile(
          active.restaurant.restaurantId,
          active.restaurant.slug,
          user.uid,
          input
        );
        await Promise.all([
          refreshActiveRestaurant(),
          refreshMemberships(active.restaurant.restaurantId),
        ]);
      } catch (err) {
        const mapped = mapFirebaseError(err, 'Could not save restaurant details.');
        throw new Error(mapped.message);
      } finally {
        setSaving(false);
      }
    },
    [active.restaurant, user, refreshActiveRestaurant, refreshMemberships]
  );

  return {
    ...active,
    saving,
    togglePublished,
    saveProfile,
  };
}
