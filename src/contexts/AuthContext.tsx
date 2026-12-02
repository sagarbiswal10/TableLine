import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { isMemberActive } from '../constants/roles';
import { auth, db } from '../lib/firebase';
import {
  loginWithEmail,
  loginWithGoogle,
  logoutUser,
  registerWithEmail,
  reloadCurrentUser,
  resendVerificationEmail,
} from '../services/authService';
import { getRestaurantById, getUserMemberships } from '../services/restaurantService';
import { claimPendingInvitesForUser, recordStaffLastLogin } from '../services/staffService';
import type { Restaurant, StaffMember, UserMembership } from '../types/models';

const ACTIVE_RESTAURANT_STORAGE_KEY = 'tableline_active_restaurant_id';

export interface AuthContextValue {
  user: User | null;
  authLoading: boolean;
  memberships: UserMembership[];
  membershipsLoading: boolean;
  activeRestaurantId: string | null;
  activeMembership: UserMembership | null;
  activeStaff: StaffMember | null;
  staffLoading: boolean;
  activeRestaurant: Restaurant | null;
  restaurantLoading: boolean;
  selectRestaurant: (restaurantId: string) => void;
  refreshMemberships: (preferredRestaurantId?: string) => Promise<void>;
  refreshActiveRestaurant: () => Promise<void>;
  refreshUserStatus: () => Promise<boolean>;
  sendVerification: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  loginGoogle: () => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoading, setMembershipsLoading] = useState(false);

  const [activeRestaurantId, setActiveRestaurantId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_RESTAURANT_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [activeRestaurant, setActiveRestaurant] = useState<Restaurant | null>(null);
  const [restaurantLoading, setRestaurantLoading] = useState(false);

  const [activeStaff, setActiveStaff] = useState<StaffMember | null>(null);
  const [staffLoading, setStaffLoading] = useState(false);
  const lastLoginRecordedRef = useRef<string | null>(null);

  const selectRestaurant = useCallback((restaurantId: string) => {
    setActiveRestaurantId(restaurantId);
    try {
      window.localStorage.setItem(ACTIVE_RESTAURANT_STORAGE_KEY, restaurantId);
    } catch {
      // Ignore storage access failures in private browsing contexts
    }
  }, []);

  const loadMemberships = useCallback(
    async (firebaseUser: User, preferredRestaurantId?: string) => {
      setMembershipsLoading(true);
      try {
        // Automatically activate any pending staff invitations matching this verified email
        if (firebaseUser.emailVerified && firebaseUser.email) {
          await claimPendingInvitesForUser(firebaseUser);
        }

        const list = await getUserMemberships(firebaseUser.uid);
        setMemberships(list);

        if (list.length === 0) {
          setActiveRestaurantId(null);
          setActiveRestaurant(null);
          setActiveStaff(null);
          return;
        }

        const storedId = (() => {
          try {
            return window.localStorage.getItem(ACTIVE_RESTAURANT_STORAGE_KEY);
          } catch {
            return null;
          }
        })();

        const targetId =
          (preferredRestaurantId &&
            list.some((m) => m.restaurantId === preferredRestaurantId) &&
            preferredRestaurantId) ||
          (storedId && list.some((m) => m.restaurantId === storedId) && storedId) ||
          list[0].restaurantId;

        selectRestaurant(targetId);
      } catch {
        setMemberships([]);
      } finally {
        setMembershipsLoading(false);
      }
    },
    [selectRestaurant]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);

      if (firebaseUser) {
        void loadMemberships(firebaseUser);
      } else {
        setMemberships([]);
        setActiveRestaurantId(null);
        setActiveRestaurant(null);
        setActiveStaff(null);
        setMembershipsLoading(false);
        setRestaurantLoading(false);
        setStaffLoading(false);
        lastLoginRecordedRef.current = null;
      }
    });

    return () => unsubscribe();
  }, [loadMemberships]);

  // Real-time subscription to the active restaurant document so operational status,
  // business hours, and ordering pause toggles stay synced across all open views.
  useEffect(() => {
    if (!user || !activeRestaurantId) {
      setActiveRestaurant(null);
      setRestaurantLoading(false);
      return;
    }

    setRestaurantLoading(true);
    const restaurantRef = doc(db, 'restaurants', activeRestaurantId);
    const unsub = onSnapshot(
      restaurantRef,
      (snap) => {
        if (snap.exists()) {
          setActiveRestaurant({
            ...(snap.data() as Restaurant),
            restaurantId: snap.id,
          });
        } else {
          setActiveRestaurant(null);
        }
        setRestaurantLoading(false);
      },
      () => {
        // Likely disabled staff or revoked access — clear restaurant data immediately
        setActiveRestaurant(null);
        setRestaurantLoading(false);
      }
    );

    return () => unsub();
  }, [user, activeRestaurantId]);

  // Real-time subscription to the current user's staff record inside the active restaurant.
  // Immediately enforces deactivation (INACTIVE) or role/permission changes live.
  useEffect(() => {
    if (!user || !activeRestaurantId) {
      setActiveStaff(null);
      setStaffLoading(false);
      return;
    }

    setStaffLoading(true);
    const staffRef = doc(db, 'restaurants', activeRestaurantId, 'staff', user.uid);
    const unsub = onSnapshot(
      staffRef,
      (snap) => {
        if (snap.exists()) {
          const staffData = { ...(snap.data() as StaffMember), uid: snap.id };
          setActiveStaff(staffData);

          const sessionKey = `${activeRestaurantId}:${user.uid}`;
          if (isMemberActive(staffData.status) && lastLoginRecordedRef.current !== sessionKey) {
            lastLoginRecordedRef.current = sessionKey;
            void recordStaffLastLogin(activeRestaurantId, user.uid);
          }
        } else {
          setActiveStaff(null);
        }
        setStaffLoading(false);
      },
      () => {
        setActiveStaff(null);
        setStaffLoading(false);
      }
    );

    return () => unsub();
  }, [user, activeRestaurantId]);

  const refreshMemberships = useCallback(
    async (preferredRestaurantId?: string) => {
      if (!auth.currentUser) return;
      await loadMemberships(auth.currentUser, preferredRestaurantId);
    },
    [loadMemberships]
  );

  const refreshActiveRestaurant = useCallback(async () => {
    if (!auth.currentUser || !activeRestaurantId) return;
    try {
      const updated = await getRestaurantById(activeRestaurantId);
      setActiveRestaurant(updated);
    } catch {
      // Preserve current state if background refresh fails
    }
  }, [activeRestaurantId]);

  const refreshUserStatus = useCallback(async (): Promise<boolean> => {
    const reloaded = await reloadCurrentUser();
    if (reloaded) {
      // Force React re-render with updated emailVerified flag
      setUser({ ...reloaded } as User);
      if (reloaded.emailVerified) {
        void loadMemberships(reloaded);
      }
      return reloaded.emailVerified;
    }
    return false;
  }, [loadMemberships]);

  const logout = useCallback(async () => {
    await logoutUser();
    try {
      window.localStorage.removeItem(ACTIVE_RESTAURANT_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors
    }
  }, []);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.restaurantId === activeRestaurantId) ?? null,
    [memberships, activeRestaurantId]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authLoading,
      memberships,
      membershipsLoading,
      activeRestaurantId,
      activeMembership,
      activeStaff,
      staffLoading,
      activeRestaurant,
      restaurantLoading,
      selectRestaurant,
      refreshMemberships,
      refreshActiveRestaurant,
      refreshUserStatus,
      sendVerification: resendVerificationEmail,
      login: loginWithEmail,
      loginGoogle: loginWithGoogle,
      register: registerWithEmail,
      logout,
    }),
    [
      user,
      authLoading,
      memberships,
      membershipsLoading,
      activeRestaurantId,
      activeMembership,
      activeStaff,
      staffLoading,
      activeRestaurant,
      restaurantLoading,
      selectRestaurant,
      refreshMemberships,
      refreshActiveRestaurant,
      refreshUserStatus,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
