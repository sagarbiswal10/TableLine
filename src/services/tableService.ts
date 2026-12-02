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
import type {
  PublicTableToken,
  RestaurantTable,
  RestaurantTableInput,
} from '../types/models';
import {
  generateSecureQrToken,
  hasDuplicateTableNumber,
  isValidQrTokenFormat,
  planBulkTableRange,
  validateTableNumber,
} from '../utils/tableUtils';

const TABLE_LOOKUP_TIMEOUT_MS = 9000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('table-lookup-timeout')), timeoutMs);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isNetworkFailure(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : '';
  return (
    code.includes('unavailable') ||
    code.includes('network') ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}

/**
 * Generates a collision-checked opaque random QR token scoped to a restaurant.
 */
async function allocateUniqueQrToken(
  restaurantId: string,
  reservedTokens: Set<string> = new Set()
): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = generateSecureQrToken(24);
    if (reservedTokens.has(candidate)) continue;

    try {
      const existingSnap = await getDoc(
        doc(db, 'restaurants', restaurantId, 'publicTableTokens', candidate)
      );
      if (!existingSnap.exists()) {
        reservedTokens.add(candidate);
        return candidate;
      }
    } catch (error) {
      if (isNetworkFailure(error)) {
        throw new AppServiceError(
          'network-error',
          'Unable to create table. Please check your connection.'
        );
      }
      throw error;
    }
  }

  throw new AppServiceError(
    'token-collision',
    'Could not generate a unique QR token. Please try again.'
  );
}

export async function getTables(restaurantId: string): Promise<RestaurantTable[]> {
  const path = `restaurants/${restaurantId}/tables`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'restaurants', restaurantId, 'tables'),
        where('restaurantId', '==', restaurantId),
        fbLimit(500)
      )
    );
    return snap.docs
      .map((d) => d.data() as RestaurantTable)
      .sort((a, b) => a.tableNumber - b.tableNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getTable(
  restaurantId: string,
  tableId: string
): Promise<RestaurantTable | null> {
  const path = `restaurants/${restaurantId}/tables/${tableId}`;
  try {
    const snap = await getDoc(doc(db, 'restaurants', restaurantId, 'tables', tableId));
    if (!snap.exists()) return null;
    return snap.data() as RestaurantTable;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export type PublicTableTokenLookupResult =
  | { status: 'valid'; table: PublicTableToken }
  | { status: 'inactive'; table: PublicTableToken }
  | { status: 'invalid' }
  | { status: 'error'; message: string };

/**
 * Resolves an opaque QR token strictly within the specified restaurantId using the zero-PII
 * single-document publicTableTokens projection.
 */
export async function getTableByToken(
  restaurantId: string,
  rawToken: string
): Promise<PublicTableTokenLookupResult> {
  const qrToken = (rawToken || '').trim();
  if (!restaurantId || !isValidQrTokenFormat(qrToken)) {
    return { status: 'invalid' };
  }

  try {
    const snap = await withTimeout(
      getDoc(doc(db, 'restaurants', restaurantId, 'publicTableTokens', qrToken)),
      TABLE_LOOKUP_TIMEOUT_MS
    );

    if (!snap.exists()) {
      return { status: 'invalid' };
    }

    const data = snap.data() as PublicTableToken;
    if (data.restaurantId !== restaurantId || data.qrToken !== qrToken) {
      return { status: 'invalid' };
    }

    if (!data.isActive) {
      return { status: 'inactive', table: data };
    }

    return { status: 'valid', table: data };
  } catch (err) {
    if (err instanceof Error && err.message === 'table-lookup-timeout') {
      return {
        status: 'error',
        message: 'Could not verify your table QR right now. You can still browse the menu.',
      };
    }
    return {
      status: 'error',
      message: 'Could not verify your table QR code right now.',
    };
  }
}

export async function createTable(
  restaurantId: string,
  input: RestaurantTableInput,
  existingTables: RestaurantTable[]
): Promise<RestaurantTable> {
  const numCheck = validateTableNumber(input.tableNumber);
  if (!numCheck.valid || numCheck.value === undefined) {
    throw new AppServiceError('validation-error', numCheck.error || 'Invalid table number.');
  }
  const tableNumber = numCheck.value;

  if (hasDuplicateTableNumber(existingTables, tableNumber)) {
    throw new AppServiceError('duplicate-table', `Table ${tableNumber} already exists.`);
  }

  const tableName = (input.tableName || '').trim().slice(0, 60);
  const isActive = Boolean(input.isActive);
  const qrToken = await allocateUniqueQrToken(restaurantId);

  const tableRef = doc(collection(db, 'restaurants', restaurantId, 'tables'));
  const tokenRef = doc(db, 'restaurants', restaurantId, 'publicTableTokens', qrToken);
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(tableRef, {
    id: tableRef.id,
    restaurantId,
    tableNumber,
    tableName,
    qrToken,
    isActive,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(tokenRef, {
    qrToken,
    restaurantId,
    tableId: tableRef.id,
    tableNumber,
    tableName,
    isActive,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    if (isNetworkFailure(error)) {
      throw new AppServiceError(
        'network-error',
        'Unable to create table. Please check your connection.'
      );
    }
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${restaurantId}/tables/${tableRef.id}`);
  }

  return {
    id: tableRef.id,
    restaurantId,
    tableNumber,
    tableName,
    qrToken,
    isActive,
    createdAt: null,
    updatedAt: null,
  };
}

export interface BulkCreateTablesResult {
  createdCount: number;
  conflicts: number[];
  conflictMessage: string | null;
}

export async function bulkCreateTables(
  restaurantId: string,
  startNumber: number,
  endNumber: number,
  existingTables: RestaurantTable[]
): Promise<BulkCreateTablesResult> {
  const plan = planBulkTableRange(
    startNumber,
    endNumber,
    existingTables.map((t) => t.tableNumber)
  );

  if (!plan.valid) {
    throw new AppServiceError('validation-error', plan.error || 'Invalid table range.');
  }

  if (plan.toCreate.length === 0) {
    return {
      createdCount: 0,
      conflicts: plan.conflicts,
      conflictMessage: plan.conflictMessage,
    };
  }

  const reservedTokens = new Set<string>(existingTables.map((t) => t.qrToken));
  const prepared: { tableNumber: number; qrToken: string }[] = [];

  for (const num of plan.toCreate) {
    const qrToken = await allocateUniqueQrToken(restaurantId, reservedTokens);
    prepared.push({ tableNumber: num, qrToken });
  }

  const now = serverTimestamp();
  const batch = writeBatch(db);

  for (const entry of prepared) {
    const tableRef = doc(collection(db, 'restaurants', restaurantId, 'tables'));
    const tokenRef = doc(db, 'restaurants', restaurantId, 'publicTableTokens', entry.qrToken);

    batch.set(tableRef, {
      id: tableRef.id,
      restaurantId,
      tableNumber: entry.tableNumber,
      tableName: '',
      qrToken: entry.qrToken,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(tokenRef, {
      qrToken: entry.qrToken,
      restaurantId,
      tableId: tableRef.id,
      tableNumber: entry.tableNumber,
      tableName: '',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    if (isNetworkFailure(error)) {
      throw new AppServiceError(
        'network-error',
        'Unable to create table. Please check your connection.'
      );
    }
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${restaurantId}/tables`);
  }

  return {
    createdCount: prepared.length,
    conflicts: plan.conflicts,
    conflictMessage: plan.conflictMessage,
  };
}

/**
 * Updates tableNumber, tableName, and isActive WITHOUT regenerating qrToken so printed QR codes stay valid.
 */
export async function updateTable(
  restaurantId: string,
  table: RestaurantTable,
  input: RestaurantTableInput,
  existingTables: RestaurantTable[]
): Promise<void> {
  const numCheck = validateTableNumber(input.tableNumber);
  if (!numCheck.valid || numCheck.value === undefined) {
    throw new AppServiceError('validation-error', numCheck.error || 'Invalid table number.');
  }
  const tableNumber = numCheck.value;

  if (hasDuplicateTableNumber(existingTables, tableNumber, table.id)) {
    throw new AppServiceError('duplicate-table', `Table ${tableNumber} already exists.`);
  }

  const tableName = (input.tableName || '').trim().slice(0, 60);
  const isActive = Boolean(input.isActive);
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurantId, 'tables', table.id), {
    tableNumber,
    tableName,
    isActive,
    updatedAt: now,
  });
  batch.update(doc(db, 'restaurants', restaurantId, 'publicTableTokens', table.qrToken), {
    tableNumber,
    tableName,
    isActive,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurantId}/tables/${table.id}`
    );
  }
}

export async function deactivateTable(
  restaurantId: string,
  table: RestaurantTable
): Promise<void> {
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurantId, 'tables', table.id), {
    isActive: false,
    updatedAt: now,
  });
  batch.update(doc(db, 'restaurants', restaurantId, 'publicTableTokens', table.qrToken), {
    isActive: false,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurantId}/tables/${table.id}`
    );
  }
}

export async function activateTable(
  restaurantId: string,
  table: RestaurantTable
): Promise<void> {
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurantId, 'tables', table.id), {
    isActive: true,
    updatedAt: now,
  });
  batch.update(doc(db, 'restaurants', restaurantId, 'publicTableTokens', table.qrToken), {
    isActive: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurantId}/tables/${table.id}`
    );
  }
}

/**
 * Atomically rotates a table's QR token, creating the new public lookup and invalidating the old one.
 */
export async function regenerateQrToken(
  restaurantId: string,
  table: RestaurantTable
): Promise<string> {
  const reserved = new Set<string>([table.qrToken]);
  const newToken = await allocateUniqueQrToken(restaurantId, reserved);
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurantId, 'tables', table.id), {
    qrToken: newToken,
    updatedAt: now,
  });
  batch.delete(doc(db, 'restaurants', restaurantId, 'publicTableTokens', table.qrToken));
  batch.set(doc(db, 'restaurants', restaurantId, 'publicTableTokens', newToken), {
    qrToken: newToken,
    restaurantId,
    tableId: table.id,
    tableNumber: table.tableNumber,
    tableName: table.tableName,
    isActive: table.isActive,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return newToken;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurantId}/tables/${table.id}`
    );
  }
}

/**
 * Permanently removes a table and its public QR token (Admin-only secondary action).
 */
export async function deleteTable(
  restaurantId: string,
  table: RestaurantTable
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'restaurants', restaurantId, 'tables', table.id));
  batch.delete(doc(db, 'restaurants', restaurantId, 'publicTableTokens', table.qrToken));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `restaurants/${restaurantId}/tables/${table.id}`
    );
  }
}
