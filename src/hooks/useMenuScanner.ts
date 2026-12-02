import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  importReviewedMenuToFirestore,
  listMenuScans,
  scanMenuWithAI,
  type ScanProgressStage,
} from '../services/aiMenuScannerService';
import type { ExtractedMenuReview, MenuCategory, MenuItem, MenuScan } from '../types/models';
import { mapFirebaseError } from '../utils/errorMapper';

export interface RunScanOptions {
  currency?: string;
  existingCategories?: MenuCategory[];
  existingItems?: MenuItem[];
}

export function useMenuScanner(restaurantId: string | null) {
  const [scans, setScans] = useState<MenuScan[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [stage, setStage] = useState<ScanProgressStage | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [activeModelUsed, setActiveModelUsed] = useState<string | null>(null);
  const [scannedFiles, setScannedFiles] = useState<File[]>([]);
  const [review, setReview] = useState<ExtractedMenuReview | null>(null);

  const [importing, setImporting] = useState(false);

  const reloadHistory = useCallback(async () => {
    if (!restaurantId) {
      setScans([]);
      setHistoryLoading(false);
      setHistoryError(null);
      return;
    }

    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const list = await listMenuScans(restaurantId);
      setScans(list);
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not load menu scan history.');
      setHistoryError(mapped.message);
    } finally {
      setHistoryLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    void reloadHistory();
  }, [reloadHistory]);

  const runScan = useCallback(
    async (files: File[], user: User, options: RunScanOptions = {}) => {
      if (!restaurantId) {
        throw new Error('No restaurant selected.');
      }

      setScanning(true);
      setScanError(null);
      setStage('uploading');

      try {
        const result = await scanMenuWithAI({
          restaurantId,
          user,
          files,
          currency: options.currency,
          existingCategories: options.existingCategories,
          existingItems: options.existingItems,
          onStageChange: (nextStage) => setStage(nextStage),
        });

        setActiveScanId(result.scanId);
        setActiveModelUsed(result.modelUsed);
        setScannedFiles(files);
        setReview(result.review);
        await reloadHistory();
        return result;
      } catch (err) {
        const mapped = mapFirebaseError(
          err,
          'Unable to read the menu. Please try another image.'
        );
        setScanError(mapped.message);
        await reloadHistory();
        throw new Error(mapped.message);
      } finally {
        setScanning(false);
        setStage(null);
      }
    },
    [restaurantId, reloadHistory]
  );

  const importReview = useCallback(
    async (existingCategories: MenuCategory[], publishOnImport: boolean) => {
      if (!restaurantId || !activeScanId || !review) {
        throw new Error('No extracted menu is ready to import.');
      }

      setImporting(true);
      try {
        const result = await importReviewedMenuToFirestore({
          restaurantId,
          scanId: activeScanId,
          review,
          existingCategories,
          publishOnImport,
          sourceFiles: scannedFiles,
        });
        await reloadHistory();
        return result;
      } catch (err) {
        const mapped = mapFirebaseError(err, 'Menu import could not be completed.');
        throw new Error(mapped.message);
      } finally {
        setImporting(false);
      }
    },
    [restaurantId, activeScanId, review, scannedFiles, reloadHistory]
  );

  const resetReview = useCallback(() => {
    setActiveScanId(null);
    setActiveModelUsed(null);
    setScannedFiles([]);
    setReview(null);
    setScanError(null);
    setStage(null);
  }, []);

  return {
    scans,
    historyLoading,
    historyError,
    reloadHistory,
    scanning,
    stage,
    scanError,
    activeScanId,
    activeModelUsed,
    review,
    setReview,
    importing,
    runScan,
    importReview,
    resetReview,
  };
}
