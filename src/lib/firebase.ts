import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import appletFirebaseConfig from '../../firebase-applet-config.json';

interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function normalizeDatabaseId(value: string | undefined): string | undefined {
  const trimmed = (value || '').trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (
    lower === 'blank' ||
    lower === 'none' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'default' ||
    lower === '(default)'
  ) {
    return undefined;
  }
  return trimmed;
}

function isPlaceholderConfig(projectId: string | undefined): boolean {
  const trimmed = (projectId || '').trim().toLowerCase();
  return !trimmed || trimmed === 'remixed-project-id' || trimmed.includes('your_');
}

function resolveFirebaseConfig(): FirebaseClientConfig {
  const hasProvisionedAppletConfig = Boolean(
    appletFirebaseConfig.apiKey &&
      appletFirebaseConfig.appId &&
      !isPlaceholderConfig(appletFirebaseConfig.projectId)
  );

  if (hasProvisionedAppletConfig) {
    return {
      apiKey: appletFirebaseConfig.apiKey,
      authDomain: appletFirebaseConfig.authDomain,
      projectId: appletFirebaseConfig.projectId,
      storageBucket: appletFirebaseConfig.storageBucket,
      messagingSenderId: appletFirebaseConfig.messagingSenderId,
      appId: appletFirebaseConfig.appId,
      firestoreDatabaseId: normalizeDatabaseId(appletFirebaseConfig.firestoreDatabaseId),
    };
  }

  const env = import.meta.env;
  return {
    apiKey: env.VITE_FIREBASE_API_KEY || '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: env.VITE_FIREBASE_APP_ID || '',
    firestoreDatabaseId: normalizeDatabaseId(env.VITE_FIREBASE_DATABASE_ID),
  };
}

const resolvedConfig = resolveFirebaseConfig();

export const isFirebaseConfigured = Boolean(
  resolvedConfig.apiKey && resolvedConfig.projectId && resolvedConfig.appId
);

export const firebaseApp: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(resolvedConfig);

export const auth: Auth = getAuth(firebaseApp);

export const db: Firestore = resolvedConfig.firestoreDatabaseId
  ? getFirestore(firebaseApp, resolvedConfig.firestoreDatabaseId)
  : getFirestore(firebaseApp);

export const storage: FirebaseStorage = getStorage(firebaseApp);

/**
 * Validates initial connectivity to Firestore on application boot.
 */
async function testConnection(): Promise<void> {
  if (!isFirebaseConfigured) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration. Firestore client is offline.');
    }
  }
}

void testConnection();
