import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit as fbLimit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AppServiceError, handleFirestoreError, OperationType } from '../lib/firestoreError';
import { MemberStatus, UserRole } from '../constants/roles';
import { VALIDATION_LIMITS } from '../constants/defaults';
import type {
  CreateRestaurantInput,
  MenuCategory,
  MenuItem,
  PublicRestaurant,
  Restaurant,
  UpdateRestaurantProfileInput,
  UserMembership,
} from '../types/models';
import { generateSlug, isValidSlug } from '../utils/slug';
import { sanitizeCreateRestaurantInput, validateCreateRestaurantInput } from '../utils/validators';

/**
 * Checks if a public restaurant slug is available.
 */
export async function checkSlugAvailability(rawSlug: string): Promise<boolean> {
  const slug = generateSlug(rawSlug);
  if (!isValidSlug(slug)) {
    return false;
  }

  const path = `publicRestaurants/${slug}`;
  try {
    const snap = await getDoc(doc(db, 'publicRestaurants', slug));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Atomically creates a multi-tenant restaurant workspace.
 */
export async function createRestaurant(
  user: User,
  input: CreateRestaurantInput
): Promise<{ restaurantId: string; slug: string }> {
  if (!user.emailVerified) {
    throw new AppServiceError(
      'email-not-verified',
      'Please verify your email address before creating a restaurant.'
    );
  }

  const validationErrors = validateCreateRestaurantInput(input);
  const firstError = Object.values(validationErrors)[0];
  if (firstError) {
    throw new AppServiceError('validation-error', firstError);
  }

  const sanitized = sanitizeCreateRestaurantInput(input);

  const available = await checkSlugAvailability(sanitized.slug);
  if (!available) {
    throw new AppServiceError(
      'slug-taken',
      `The menu address "/menu/${sanitized.slug}" is already taken. Please choose another slug.`
    );
  }

  const restaurantRef = doc(collection(db, 'restaurants'));
  const restaurantId = restaurantRef.id;
  const staffRef = doc(db, 'restaurants', restaurantId, 'staff', user.uid);
  const publicRef = doc(db, 'publicRestaurants', sanitized.slug);
  const membershipRef = doc(db, 'userMemberships', user.uid, 'restaurants', restaurantId);

  const ownerName = (user.displayName || user.email?.split('@')[0] || 'Owner')
    .trim()
    .slice(0, VALIDATION_LIMITS.USER_NAME_MAX);
  const ownerEmail = (user.email || '').trim().slice(0, VALIDATION_LIMITS.EMAIL_MAX);

  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(restaurantRef, {
    restaurantId,
    ownerId: user.uid,
    name: sanitized.name,
    slug: sanitized.slug,
    description: sanitized.description,
    logoUrl: sanitized.logoUrl,
    coverImageUrl: sanitized.coverImageUrl,
    phone: sanitized.phone,
    email: sanitized.email || ownerEmail,
    address: sanitized.address,
    city: sanitized.city,
    state: sanitized.state,
    country: sanitized.country,
    currency: sanitized.currency,
    timezone: sanitized.timezone,
    isPublished: sanitized.isPublished,
    isOpen: sanitized.isOpen,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(staffRef, {
    uid: user.uid,
    restaurantId,
    name: ownerName,
    email: ownerEmail,
    role: UserRole.OWNER,
    status: MemberStatus.ACTIVE,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(publicRef, {
    restaurantId,
    ownerId: user.uid,
    name: sanitized.name,
    slug: sanitized.slug,
    description: sanitized.description,
    logoUrl: sanitized.logoUrl,
    coverImageUrl: sanitized.coverImageUrl,
    city: sanitized.city,
    state: sanitized.state,
    country: sanitized.country,
    currency: sanitized.currency,
    timezone: sanitized.timezone,
    isPublished: sanitized.isPublished,
    isOpen: sanitized.isOpen,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(membershipRef, {
    restaurantId,
    restaurantName: sanitized.name,
    restaurantSlug: sanitized.slug,
    role: UserRole.OWNER,
    status: MemberStatus.ACTIVE,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return { restaurantId, slug: sanitized.slug };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${restaurantId}`);
  }
}

/**
 * Atomically updates restaurant publication status across private tenant and public storefront.
 */
export async function updateRestaurantPublication(
  restaurantId: string,
  slug: string,
  isPublished: boolean
): Promise<void> {
  const path = `restaurants/${restaurantId}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'restaurants', restaurantId), {
    isPublished,
    updatedAt: now,
  });

  batch.update(doc(db, 'publicRestaurants', slug), {
    isPublished,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomically updates restaurant profile details across private record, public storefront, and user membership.
 */
export async function updateRestaurantProfile(
  restaurantId: string,
  slug: string,
  uid: string,
  input: UpdateRestaurantProfileInput
): Promise<void> {
  const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.RESTAURANT_NAME_MAX);
  if (cleanName.length < VALIDATION_LIMITS.RESTAURANT_NAME_MIN) {
    throw new AppServiceError(
      'validation-error',
      `Restaurant name must be at least ${VALIDATION_LIMITS.RESTAURANT_NAME_MIN} characters.`
    );
  }

  const now = serverTimestamp();
  const batch = writeBatch(db);

  const sharedPublic = {
    name: cleanName,
    description: input.description.trim().slice(0, VALIDATION_LIMITS.DESCRIPTION_MAX),
    city: input.city.trim().slice(0, VALIDATION_LIMITS.CITY_MAX),
    state: input.state.trim().slice(0, VALIDATION_LIMITS.STATE_MAX),
    country: input.country.trim().slice(0, VALIDATION_LIMITS.COUNTRY_MAX) || 'India',
    currency: input.currency.trim().slice(0, VALIDATION_LIMITS.CURRENCY_MAX) || 'INR',
    timezone: input.timezone.trim().slice(0, VALIDATION_LIMITS.TIMEZONE_MAX) || 'Asia/Kolkata',
    isPublished: Boolean(input.isPublished),
    isOpen: Boolean(input.isOpen),
    updatedAt: now,
  };

  batch.update(doc(db, 'restaurants', restaurantId), {
    ...sharedPublic,
    phone: input.phone.trim().slice(0, VALIDATION_LIMITS.PHONE_MAX),
    email: input.email.trim().slice(0, VALIDATION_LIMITS.EMAIL_MAX),
    address: input.address.trim().slice(0, VALIDATION_LIMITS.ADDRESS_MAX),
  });

  batch.update(doc(db, 'publicRestaurants', slug), sharedPublic);

  batch.update(doc(db, 'userMemberships', uid, 'restaurants', restaurantId), {
    restaurantName: cleanName,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurantId}`);
  }
}

export async function getUserMemberships(uid: string): Promise<UserMembership[]> {
  const path = `userMemberships/${uid}/restaurants`;
  try {
    const snapshot = await getDocs(
      query(collection(db, 'userMemberships', uid, 'restaurants'), fbLimit(100))
    );
    return snapshot.docs.map((docSnap) => docSnap.data() as UserMembership);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getRestaurantById(restaurantId: string): Promise<Restaurant | null> {
  const path = `restaurants/${restaurantId}`;
  try {
    const snap = await getDoc(doc(db, 'restaurants', restaurantId));
    if (!snap.exists()) return null;
    return snap.data() as Restaurant;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Fetches public-only storefront data by URL slug for the Customer Portal.
 * Respects isPublished: returns null if the restaurant is unpublished for non-owners.
 */
export async function getPublicRestaurantBySlug(slug: string): Promise<PublicRestaurant | null> {
  const normalizedSlug = generateSlug(slug);
  if (!isValidSlug(normalizedSlug)) {
    return null;
  }

  const path = `publicRestaurants/${normalizedSlug}`;
  try {
    const snap = await getDoc(doc(db, 'publicRestaurants', normalizedSlug));
    if (!snap.exists()) return null;
    const data = snap.data() as PublicRestaurant;
    if (!data.isPublished) return null;
    return data;
  } catch (error) {
    // If unpublished restaurant denied by security rules for public visitors, show friendly not-found
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Fetches ONLY published categories and published menu items scoped strictly to restaurantId.
 */
export async function getPublicMenuByRestaurantId(
  restaurantId: string
): Promise<{ categories: MenuCategory[]; items: MenuItem[] }> {
  const categoriesPath = `restaurants/${restaurantId}/categories`;
  const menuPath = `restaurants/${restaurantId}/menuItems`;

  try {
    const [categoriesSnap, itemsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'restaurants', restaurantId, 'categories'),
          where('restaurantId', '==', restaurantId),
          where('isPublished', '==', true),
          where('isActive', '==', true),
          fbLimit(200)
        )
      ),
      getDocs(
        query(
          collection(db, 'restaurants', restaurantId, 'menuItems'),
          where('restaurantId', '==', restaurantId),
          where('isPublished', '==', true),
          fbLimit(500)
        )
      ),
    ]);

    const categories = categoriesSnap.docs
      .map((d) => d.data() as MenuCategory)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const publishedCatIds = new Set(categories.map((c) => c.id));

    const items = itemsSnap.docs
      .map((d) => d.data() as MenuItem)
      .filter((item) => publishedCatIds.has(item.categoryId))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return { categories, items };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${categoriesPath}|${menuPath}`);
  }
}
