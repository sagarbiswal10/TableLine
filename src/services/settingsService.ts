import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { VALIDATION_LIMITS } from '../constants/defaults';
import type { UserRole } from '../constants/roles';
import { db } from '../lib/firebase';
import { AppServiceError, handleFirestoreError, OperationType } from '../lib/firestoreError';
import type {
  AuditLogAction,
  GeneralSettingsInput,
  ManualStatusOverride,
  NotificationSettings,
  OrderingSettings,
  Restaurant,
  WeeklyBusinessHours,
} from '../types/models';
import {
  getRestaurantOperatingStatus,
  normalizeBusinessHours,
  normalizeOrderingSettings,
  validateWeeklyBusinessHours,
} from './restaurantStatusService';
import { generateSlug, isValidSlug } from '../utils/slug';
import { normalizeOptionalUrl, validateGeneralSettings } from '../utils/settingsValidators';

export const ORDERS_SOUND_STORAGE_KEY = 'tableline:orders-sound-enabled:v1';
export const KITCHEN_SOUND_STORAGE_KEY = 'tableline:kitchen-sound-enabled:v1';

export interface SettingsActor {
  uid: string;
  name: string;
  role: UserRole;
}

export function syncLocalSoundPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const val = enabled ? 'true' : 'false';
    window.localStorage.setItem(ORDERS_SOUND_STORAGE_KEY, val);
    window.localStorage.setItem(KITCHEN_SOUND_STORAGE_KEY, val);
  } catch {
    // Ignore storage errors in private browsing
  }
}

export function readLocalSoundPreference(fallback: boolean = true): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const stored = window.localStorage.getItem(ORDERS_SOUND_STORAGE_KEY);
    if (stored === 'false') return false;
    if (stored === 'true') return true;
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

export function buildAuditLogPayload(
  restaurantId: string,
  logId: string,
  actor: SettingsActor,
  params: {
    action: AuditLogAction;
    summary: string;
    details?: string;
    targetId?: string | null;
    targetName?: string | null;
  }
) {
  return {
    id: logId,
    restaurantId,
    action: params.action,
    actorUid: actor.uid,
    actorName: (actor.name || 'Staff').trim().slice(0, 120) || 'Staff',
    actorRole: actor.role,
    ...(params.targetId ? { targetId: params.targetId.slice(0, 128) } : {}),
    ...(params.targetName ? { targetName: params.targetName.slice(0, 120) } : {}),
    summary: params.summary.trim().slice(0, 240),
    ...(params.details ? { details: params.details.trim().slice(0, 500) } : {}),
    createdAt: serverTimestamp(),
  };
}

export async function saveGeneralSettings(
  restaurant: Restaurant,
  actor: SettingsActor,
  input: GeneralSettingsInput
): Promise<{ slugChanged: boolean; newSlug: string }> {
  const errors = validateGeneralSettings(input);
  const firstErr = Object.values(errors)[0];
  if (firstErr) {
    throw new AppServiceError('validation-error', firstErr);
  }

  const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.RESTAURANT_NAME_MAX);
  const cleanSlug = generateSlug(input.slug);
  if (!isValidSlug(cleanSlug)) {
    throw new AppServiceError('validation-error', 'Enter a valid URL-safe restaurant slug.');
  }

  const slugChanged = cleanSlug !== restaurant.slug;
  if (slugChanged) {
    const existingSlugSnap = await getDoc(doc(db, 'publicRestaurants', cleanSlug));
    if (existingSlugSnap.exists()) {
      throw new AppServiceError(
        'slug-taken',
        `The menu link "/menu/${cleanSlug}" is already in use. Please choose another slug.`
      );
    }
  }

  const cleanWebsite = normalizeOptionalUrl(input.website);
  const cleanWhatsapp = input.whatsapp.trim().slice(0, 100);
  const nextSocialLinks = {
    instagram: restaurant.socialLinks?.instagram || '',
    facebook: restaurant.socialLinks?.facebook || '',
    website: cleanWebsite,
    whatsapp: cleanWhatsapp,
  };

  const sharedPublicUpdate = {
    name: cleanName,
    description: input.description.trim().slice(0, VALIDATION_LIMITS.DESCRIPTION_MAX),
    city: input.city.trim().slice(0, VALIDATION_LIMITS.CITY_MAX),
    state: input.state.trim().slice(0, VALIDATION_LIMITS.STATE_MAX),
    pincode: input.pincode.trim().slice(0, 20),
    country: input.country.trim().slice(0, VALIDATION_LIMITS.COUNTRY_MAX) || 'India',
    currency: input.currency.trim().slice(0, VALIDATION_LIMITS.CURRENCY_MAX) || 'INR',
    timezone: input.timezone.trim().slice(0, VALIDATION_LIMITS.TIMEZONE_MAX) || 'Asia/Kolkata',
    socialLinks: nextSocialLinks,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  const restaurantRef = doc(db, 'restaurants', restaurant.restaurantId);

  batch.update(restaurantRef, {
    ...sharedPublicUpdate,
    ...(slugChanged ? { slug: cleanSlug } : {}),
    phone: input.phone.trim().slice(0, VALIDATION_LIMITS.PHONE_MAX),
    email: input.email.trim().slice(0, VALIDATION_LIMITS.EMAIL_MAX),
    website: cleanWebsite,
    whatsapp: cleanWhatsapp,
    address: input.address.trim().slice(0, VALIDATION_LIMITS.ADDRESS_MAX),
    addressLine2: input.addressLine2.trim().slice(0, 200),
  });

  if (slugChanged) {
    const newPublicRef = doc(db, 'publicRestaurants', cleanSlug);
    const oldPublicRef = doc(db, 'publicRestaurants', restaurant.slug);
    batch.set(newPublicRef, {
      restaurantId: restaurant.restaurantId,
      ownerId: restaurant.ownerId,
      slug: cleanSlug,
      logoUrl: restaurant.logoUrl || '',
      coverImageUrl: restaurant.coverImageUrl || '',
      isPublished: restaurant.isPublished,
      isOpen: restaurant.isOpen,
      ...(restaurant.tagline ? { tagline: restaurant.tagline } : {}),
      ...(restaurant.theme ? { theme: restaurant.theme } : {}),
      ...(restaurant.businessHours ? { businessHours: restaurant.businessHours } : {}),
      ...(restaurant.manualStatusOverride
        ? { manualStatusOverride: restaurant.manualStatusOverride }
        : {}),
      ...(restaurant.manualOverrideReason
        ? { manualOverrideReason: restaurant.manualOverrideReason }
        : {}),
      ...(restaurant.orderingSettings
        ? { orderingSettings: restaurant.orderingSettings }
        : {}),
      ...sharedPublicUpdate,
      createdAt: serverTimestamp(),
    });
    batch.delete(oldPublicRef);
  } else {
    batch.update(doc(db, 'publicRestaurants', restaurant.slug), sharedPublicUpdate);
  }

  batch.update(
    doc(db, 'userMemberships', actor.uid, 'restaurants', restaurant.restaurantId),
    {
      restaurantName: cleanName,
      restaurantSlug: cleanSlug,
      updatedAt: serverTimestamp(),
    }
  );

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'GENERAL_SETTINGS_UPDATED',
      summary: slugChanged
        ? `Updated general settings and changed menu URL slug to /menu/${cleanSlug}`
        : `Updated general restaurant settings for ${cleanName}`,
    })
  );

  try {
    await batch.commit();
    return { slugChanged, newSlug: cleanSlug };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.restaurantId}`);
  }
}

export async function saveBusinessHours(
  restaurant: Restaurant,
  actor: SettingsActor,
  businessHours: WeeklyBusinessHours,
  manualStatusOverride: ManualStatusOverride,
  manualOverrideReason: string = ''
): Promise<void> {
  const normalized = normalizeBusinessHours(businessHours);
  const errors = validateWeeklyBusinessHours(normalized);
  const firstErr = Object.values(errors)[0];
  if (firstErr) {
    throw new AppServiceError('validation-error', firstErr);
  }

  const cleanReason = manualOverrideReason.trim().slice(0, 160);
  const computed = getRestaurantOperatingStatus({
    ...restaurant,
    businessHours: normalized,
    manualStatusOverride,
    manualOverrideReason: cleanReason,
  });

  const payload = {
    businessHours: normalized,
    manualStatusOverride,
    manualOverrideReason: cleanReason,
    isOpen: computed.restaurantStatus === 'OPEN',
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurant.restaurantId), payload);
  batch.update(doc(db, 'publicRestaurants', restaurant.slug), payload);

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'BUSINESS_HOURS_UPDATED',
      summary:
        manualStatusOverride === 'AUTOMATIC'
          ? 'Updated weekly business hours (automatic schedule active)'
          : `Updated business hours with manual override (${manualStatusOverride})`,
      ...(cleanReason ? { details: cleanReason } : {}),
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.restaurantId}`);
  }
}

export async function saveOrderingSettings(
  restaurant: Restaurant,
  actor: SettingsActor,
  settings: OrderingSettings
): Promise<void> {
  const normalized = normalizeOrderingSettings(settings);
  const payload = {
    orderingSettings: normalized,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurant.restaurantId), payload);
  batch.update(doc(db, 'publicRestaurants', restaurant.slug), payload);

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'ORDERING_SETTINGS_UPDATED',
      summary: 'Updated customer ordering settings',
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.restaurantId}`);
  }
}

export async function setOrderingPaused(
  restaurant: Restaurant,
  actor: SettingsActor,
  paused: boolean,
  reason: string = ''
): Promise<void> {
  const current = normalizeOrderingSettings(restaurant.orderingSettings);
  const cleanReason = paused ? reason.trim().slice(0, 140) : '';
  const nextOrderingSettings: OrderingSettings = {
    ...current,
    orderingPaused: paused,
    orderingPauseReason: cleanReason,
    orderingPausedAt: paused ? new Date().toISOString() : null,
    orderingPausedBy: paused ? actor.uid : null,
  };

  const payload = {
    orderingSettings: nextOrderingSettings,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurant.restaurantId), payload);
  batch.update(doc(db, 'publicRestaurants', restaurant.slug), payload);

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: paused ? 'ORDERING_PAUSED' : 'ORDERING_RESUMED',
      summary: paused
        ? cleanReason
          ? `Paused ordering (${cleanReason})`
          : 'Paused incoming customer orders'
        : 'Resumed incoming customer orders',
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.restaurantId}`);
  }
}

export async function setManualStatusOverride(
  restaurant: Restaurant,
  actor: SettingsActor,
  override: ManualStatusOverride,
  reason: string = ''
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 160);
  const computed = getRestaurantOperatingStatus({
    ...restaurant,
    manualStatusOverride: override,
    manualOverrideReason: cleanReason,
  });

  const payload = {
    manualStatusOverride: override,
    manualOverrideReason: cleanReason,
    isOpen: computed.restaurantStatus === 'OPEN',
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurant.restaurantId), payload);
  batch.update(doc(db, 'publicRestaurants', restaurant.slug), payload);

  const action: AuditLogAction =
    override === 'FORCE_CLOSED'
      ? 'RESTAURANT_FORCE_CLOSED'
      : override === 'FORCE_OPEN'
      ? 'RESTAURANT_FORCE_OPEN'
      : 'RESTAURANT_AUTO_SCHEDULE';

  const summary =
    override === 'FORCE_CLOSED'
      ? 'Manually closed restaurant'
      : override === 'FORCE_OPEN'
      ? 'Manually forced restaurant open'
      : 'Returned restaurant status to automatic schedule';

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action,
      summary,
      ...(cleanReason ? { details: cleanReason } : {}),
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.restaurantId}`);
  }
}

export async function saveNotificationSettings(
  restaurant: Restaurant,
  settings: NotificationSettings
): Promise<void> {
  const cleanSettings: NotificationSettings = {
    newOrderSound: Boolean(settings.newOrderSound),
    browserNotifications: Boolean(settings.browserNotifications),
    orderStatusNotifications: Boolean(settings.orderStatusNotifications),
  };

  // Sync Prompt 6 sound storage keys immediately so Orders & KDS share the single setting
  syncLocalSoundPreference(cleanSettings.newOrderSound);

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurant.restaurantId), {
    notificationSettings: cleanSettings,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.restaurantId}`);
  }
}
