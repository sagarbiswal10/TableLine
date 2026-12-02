import { useEffect, useState } from 'react';
import type { CustomerTableContextState } from '../types/models';
import { getTableByToken } from '../services/tableService';

const TABLE_CONTEXT_STORAGE_PREFIX = 'tableline:table-ctx:v1:';

interface StoredTableContext {
  restaurantId: string;
  tableId: string;
  tableNumber: number;
  tableName: string;
  qrToken: string;
}

function readStoredContext(restaurantId: string): StoredTableContext | null {
  if (typeof window === 'undefined' || !restaurantId) return null;
  try {
    const raw = window.sessionStorage.getItem(
      `${TABLE_CONTEXT_STORAGE_PREFIX}${restaurantId}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTableContext>;
    if (
      parsed &&
      parsed.restaurantId === restaurantId &&
      typeof parsed.tableId === 'string' &&
      typeof parsed.tableNumber === 'number' &&
      typeof parsed.qrToken === 'string'
    ) {
      return {
        restaurantId: parsed.restaurantId,
        tableId: parsed.tableId,
        tableNumber: parsed.tableNumber,
        tableName: typeof parsed.tableName === 'string' ? parsed.tableName : '',
        qrToken: parsed.qrToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredContext(ctx: StoredTableContext): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${TABLE_CONTEXT_STORAGE_PREFIX}${ctx.restaurantId}`,
      JSON.stringify(ctx)
    );
  } catch {
    // Ignore restricted storage environments
  }
}

function clearStoredContext(restaurantId: string): void {
  if (typeof window === 'undefined' || !restaurantId) return;
  try {
    window.sessionStorage.removeItem(
      `${TABLE_CONTEXT_STORAGE_PREFIX}${restaurantId}`
    );
  } catch {
    // Ignore restricted storage environments
  }
}

const EMPTY_CONTEXT: CustomerTableContextState = {
  status: 'idle',
  restaurantId: null,
  tableId: null,
  tableNumber: null,
  tableName: null,
  qrToken: null,
  isValid: false,
  isActive: false,
  notice: null,
};

/**
 * Resolves and persists restaurant-scoped customer table context from scanned QR tokens.
 * - Strictly scoped by restaurantId so switching restaurants never leaks a previous table.
 * - Scanning a new table QR replaces any prior table context immediately.
 * - Inactive or invalid tokens never produce a valid ordering context.
 */
export function useTableContext(
  restaurantId: string | null,
  urlToken: string | null
): CustomerTableContextState {
  const [state, setState] = useState<CustomerTableContextState>(EMPTY_CONTEXT);

  useEffect(() => {
    if (!restaurantId) {
      setState(EMPTY_CONTEXT);
      return;
    }

    const trimmedUrlToken = (urlToken || '').trim();
    const stored = trimmedUrlToken ? null : readStoredContext(restaurantId);
    const tokenToVerify = trimmedUrlToken || stored?.qrToken || '';

    if (!tokenToVerify) {
      setState({
        status: 'none',
        restaurantId,
        tableId: null,
        tableNumber: null,
        tableName: null,
        qrToken: null,
        isValid: false,
        isActive: false,
        notice: null,
      });
      return;
    }

    let cancelled = false;
    setState((prev) => ({
      ...prev,
      status: 'loading',
      restaurantId,
      notice: null,
    }));

    void (async () => {
      const result = await getTableByToken(restaurantId, tokenToVerify);
      if (cancelled) return;

      if (result.status === 'valid') {
        writeStoredContext({
          restaurantId,
          tableId: result.table.tableId,
          tableNumber: result.table.tableNumber,
          tableName: result.table.tableName || '',
          qrToken: result.table.qrToken,
        });
        setState({
          status: 'valid',
          restaurantId,
          tableId: result.table.tableId,
          tableNumber: result.table.tableNumber,
          tableName: result.table.tableName || null,
          qrToken: result.table.qrToken,
          isValid: true,
          isActive: true,
          notice: null,
        });
        return;
      }

      // Clear any stale stored session if the scanned or stored token is no longer active/valid
      clearStoredContext(restaurantId);

      if (result.status === 'inactive') {
        setState({
          status: 'inactive',
          restaurantId,
          tableId: null,
          tableNumber: null,
          tableName: null,
          qrToken: null,
          isValid: false,
          isActive: false,
          notice: 'This table is currently unavailable.',
        });
        return;
      }

      if (result.status === 'invalid') {
        setState({
          status: 'invalid',
          restaurantId,
          tableId: null,
          tableNumber: null,
          tableName: null,
          qrToken: null,
          isValid: false,
          isActive: false,
          notice: trimmedUrlToken ? 'Table information could not be verified.' : null,
        });
        return;
      }

      setState({
        status: 'error',
        restaurantId,
        tableId: null,
        tableNumber: null,
        tableName: null,
        qrToken: null,
        isValid: false,
        isActive: false,
        notice: 'Table information could not be verified.',
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [restaurantId, urlToken]);

  return state;
}
