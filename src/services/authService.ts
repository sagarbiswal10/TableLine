import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { VALIDATION_LIMITS } from '../constants/defaults';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Persists or updates the user's private profile document once their email is verified.
 * Roles are never written to /users/{uid}.
 */
export async function syncUserProfile(user: User, fallbackName?: string): Promise<void> {
  if (!user.emailVerified || !user.email) {
    return;
  }

  const profilePath = `users/${user.uid}`;
  const profileRef = doc(db, 'users', user.uid);
  const displayName = (user.displayName || fallbackName || user.email.split('@')[0] || 'User')
    .trim()
    .slice(0, VALIDATION_LIMITS.USER_NAME_MAX);

  try {
    const existingSnap = await getDoc(profileRef);
    if (!existingSnap.exists()) {
      await setDoc(profileRef, {
        uid: user.uid,
        name: displayName,
        email: user.email.slice(0, VALIDATION_LIMITS.EMAIL_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<User> {
  const trimmedName = name.trim().slice(0, VALIDATION_LIMITS.USER_NAME_MAX);
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);

  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }

  // Send verification email so user can satisfy verified-write security rules
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // Non-fatal if verification email rate-limited; UI exposes resend option
  }

  return credential.user;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  if (credential.user.emailVerified) {
    await syncUserProfile(credential.user);
  }
  return credential.user;
}

export async function loginWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  await syncUserProfile(credential.user);
  return credential.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No authenticated user found.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  if (auth.currentUser.emailVerified) {
    await syncUserProfile(auth.currentUser);
  }
  return auth.currentUser;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}
