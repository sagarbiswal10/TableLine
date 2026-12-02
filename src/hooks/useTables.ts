import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  RestaurantTable,
  RestaurantTableInput,
  TableFilterStatus,
} from '../types/models';
import {
  activateTable,
  bulkCreateTables,
  createTable,
  deactivateTable,
  deleteTable,
  getTables,
  regenerateQrToken,
  updateTable,
} from '../services/tableService';
import { mapFirebaseError } from '../utils/errorMapper';
import { computeTableStats, filterTables } from '../utils/tableUtils';

export function useTables(restaurantId: string | null) {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TableFilterStatus>('all');
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!restaurantId) {
      setTables([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const list = await getTables(restaurantId);
      setTables(list);
    } catch (err) {
      const mapped = mapFirebaseError(
        err,
        'Could not load restaurant tables. Please try again.'
      );
      setError(mapped.message);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const stats = useMemo(() => computeTableStats(tables), [tables]);

  const filteredTables = useMemo(
    () => filterTables(tables, searchQuery, statusFilter),
    [tables, searchQuery, statusFilter]
  );

  const addTable = useCallback(
    async (input: RestaurantTableInput) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const created = await createTable(restaurantId, input, tables);
      setTables((prev) =>
        [...prev, created].sort((a, b) => a.tableNumber - b.tableNumber)
      );
      return created;
    },
    [restaurantId, tables]
  );

  const addTablesBulk = useCallback(
    async (startNumber: number, endNumber: number) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const result = await bulkCreateTables(restaurantId, startNumber, endNumber, tables);
      if (result.createdCount > 0) {
        await reload();
      }
      return result;
    },
    [restaurantId, tables, reload]
  );

  const editTable = useCallback(
    async (table: RestaurantTable, input: RestaurantTableInput) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      setMutatingId(table.id);
      try {
        await updateTable(restaurantId, table, input, tables);
        setTables((prev) =>
          prev
            .map((t) =>
              t.id === table.id
                ? {
                    ...t,
                    tableNumber: input.tableNumber,
                    tableName: input.tableName.trim(),
                    isActive: input.isActive,
                  }
                : t
            )
            .sort((a, b) => a.tableNumber - b.tableNumber)
        );
      } finally {
        setMutatingId(null);
      }
    },
    [restaurantId, tables]
  );

  const toggleTableActive = useCallback(
    async (table: RestaurantTable) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      setMutatingId(table.id);
      try {
        if (table.isActive) {
          await deactivateTable(restaurantId, table);
        } else {
          await activateTable(restaurantId, table);
        }
        setTables((prev) =>
          prev.map((t) => (t.id === table.id ? { ...t, isActive: !table.isActive } : t))
        );
      } finally {
        setMutatingId(null);
      }
    },
    [restaurantId]
  );

  const rotateTableQr = useCallback(
    async (table: RestaurantTable) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      setMutatingId(table.id);
      try {
        const newToken = await regenerateQrToken(restaurantId, table);
        setTables((prev) =>
          prev.map((t) => (t.id === table.id ? { ...t, qrToken: newToken } : t))
        );
        return newToken;
      } finally {
        setMutatingId(null);
      }
    },
    [restaurantId]
  );

  const removeTable = useCallback(
    async (table: RestaurantTable) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      setMutatingId(table.id);
      try {
        await deleteTable(restaurantId, table);
        setTables((prev) => prev.filter((t) => t.id !== table.id));
      } finally {
        setMutatingId(null);
      }
    },
    [restaurantId]
  );

  return {
    tables,
    filteredTables,
    stats,
    loading,
    error,
    mutatingId,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    reload,
    addTable,
    addTablesBulk,
    editTable,
    toggleTableActive,
    rotateTableQr,
    removeTable,
  };
}
