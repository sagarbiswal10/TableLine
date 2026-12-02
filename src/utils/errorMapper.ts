export interface FriendlyError {
  code: string;
  title: string;
  message: string;
}

function extractErrorCode(error: unknown): string {
  if (!error) return 'unknown';

  if (typeof error === 'object' && error !== null) {
    const maybeCode = (error as { code?: unknown }).code;
    if (typeof maybeCode === 'string' && maybeCode.trim().length > 0) {
      return maybeCode.trim();
    }
  }

  if (error instanceof Error) {
    const msg = error.message;
    // Check if structured FirestoreErrorInfo JSON was thrown
    if (msg.startsWith('{') && msg.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed.error?.toLowerCase().includes('permission')) {
          return 'permission-denied';
        }
        if (parsed.error?.toLowerCase().includes('offline')) {
          return 'unavailable';
        }
      } catch {
        // Fall through to substring checks
      }
    }

    if (msg.includes('auth/')) {
      const match = msg.match(/auth\/[a-z-]+/);
      if (match) return match[0];
    }
    if (msg.toLowerCase().includes('permission')) return 'permission-denied';
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('network')) {
      return 'network-error';
    }
    if (msg.toLowerCase().includes('quota exceeded')) return 'resource-exhausted';
  }

  return 'unknown';
}

export function mapFirebaseError(error: unknown, fallbackMessage?: string): FriendlyError {
  if (
    typeof error === 'object' &&
    error !== null &&
    'userMessage' in error &&
    typeof (error as { userMessage?: unknown }).userMessage === 'string' &&
    (error as { userMessage: string }).userMessage.trim().length > 0
  ) {
    const code = extractErrorCode(error);
    const userMessage = (error as { userMessage: string }).userMessage.trim();
    const titleByCode: Record<string, string> = {
      'invalid-file': 'Invalid file',
      'invalid-file-type': 'Invalid file',
      'invalid-file-content': 'Invalid file',
      'file-too-large': 'File too large',
      'ai-not-configured': 'AI scanning unavailable',
      'ai-unavailable': 'AI scanning unavailable',
      'ai-rate-limited': 'AI scanner busy',
      'ai-extraction-failed': 'Menu scan failed',
      'invalid-ai-response': 'Unable to read menu',
      'no-menu-detected': 'No menu detected',
      'network-error': 'Network connection failed',
      unauthorized: 'Session expired',
      forbidden: 'Access restricted',
      'email-not-verified': 'Email verification required',
      'missing-price': 'Missing item prices',
      'nothing-to-import': 'Nothing selected',
    };
    return {
      code,
      title: titleByCode[code] || 'Action could not be completed',
      message: userMessage,
    };
  }

  const code = extractErrorCode(error);

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        title: 'Invalid credentials',
        message: 'We could not match that email and password. Please double-check and try again.',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        title: 'Account already exists',
        message: 'An account with this email is already registered. Sign in instead.',
      };
    case 'auth/weak-password':
      return {
        code,
        title: 'Password is too weak',
        message: 'Choose a stronger password with at least 8 characters.',
      };
    case 'auth/invalid-email':
      return {
        code,
        title: 'Invalid email address',
        message: 'Please enter a valid email address.',
      };
    case 'auth/too-many-requests':
      return {
        code,
        title: 'Too many attempts',
        message: 'Access is temporarily paused after repeated attempts. Wait a moment and try again.',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        title: 'Sign-in method not enabled',
        message:
          'Email & Password sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method). You can sign in with Google right now.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        title: 'Sign-in cancelled',
        message: 'The sign-in window was closed before completing authentication.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        title: 'Popup blocked',
        message: 'Your browser blocked the sign-in popup. Allow popups for this site and try again.',
      };
    case 'auth/network-request-failed':
    case 'network-error':
    case 'unavailable':
      return {
        code,
        title: 'Connection unavailable',
        message: 'Network connection failed. Please check your connection and try again.',
      };
    case 'permission-denied':
      return {
        code,
        title: 'Access restricted',
        message: 'You do not have permission to perform this action or view this restaurant record.',
      };
    case 'resource-exhausted':
      return {
        code,
        title: 'Service quota reached',
        message: 'The daily database quota has been reached. Please try again later.',
      };
    case 'slug-taken':
      return {
        code,
        title: 'Menu link already taken',
        message: 'That restaurant web address is already in use. Choose another slug to continue.',
      };
    case 'email-not-verified':
      return {
        code,
        title: 'Email verification required',
        message: 'Please verify your email address before creating a restaurant workspace.',
      };
    case 'restaurant-not-found':
      return {
        code,
        title: 'Restaurant not found',
        message: 'We could not find a published restaurant menu at this link.',
      };
    default:
      return {
        code,
        title: 'Something went wrong',
        message:
          fallbackMessage ||
          'An unexpected issue occurred while completing your request. Please try again.',
      };
  }
}
