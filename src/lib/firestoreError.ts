import { auth } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export class AppServiceError extends Error {
  public readonly code: string;
  public readonly userMessage: string;
  public readonly operationType?: OperationType;
  public readonly path?: string | null;

  constructor(
    code: string,
    userMessage: string,
    originalMessage?: string,
    operationType?: OperationType,
    path?: string | null
  ) {
    super(originalMessage || userMessage);
    this.name = 'AppServiceError';
    this.code = code;
    this.userMessage = userMessage;
    this.operationType = operationType;
    this.path = path;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const includeEmail = Boolean(import.meta.env.DEV);
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: includeEmail ? auth.currentUser?.email ?? null : null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: includeEmail ? provider.email : null,
        })) || [],
    },
    operationType,
    path,
  };

  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
