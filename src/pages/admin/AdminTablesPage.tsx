import { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Info,
  Layers,
  Plus,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Store,
  Trash2,
} from 'lucide-react';
import { UserRole } from '../../constants/roles';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { useRestaurant } from '../../hooks/useRestaurant';
import { useTables } from '../../hooks/useTables';
import { useToast } from '../../hooks/useToast';
import type { RestaurantTable, TableFilterStatus } from '../../types/models';
import {
  copyTableLink,
  downloadTableQrPng,
  getQrBaseUrlInfo,
  getTableQrUrl,
  triggerQrPrint,
} from '../../services/qrService';
import { BulkCreateTablesModal } from '../../components/admin/BulkCreateTablesModal';
import { PrintableQrSheet } from '../../components/admin/PrintableQrSheet';
import { QrCodeImage } from '../../components/admin/QrCodeImage';
import { TableFormModal } from '../../components/admin/TableFormModal';
import { TableQrModal } from '../../components/admin/TableQrModal';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Loader,
} from '../../components/ui';

const FILTER_OPTIONS: { value: TableFilterStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export function AdminTablesPage() {
  const { activeMembership } = useAuth();
  const { restaurant, loading: restaurantLoading } = useRestaurant();
  const toast = useToast();

  const {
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
  } = useTables(restaurant?.restaurantId ?? null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<RestaurantTable | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [qrModalTableId, setQrModalTableId] = useState<string | null>(null);
  const [gridModalOpen, setGridModalOpen] = useState(false);
  const [printTables, setPrintTables] = useState<RestaurantTable[]>([]);
  const [confirmRegenerateTable, setConfirmRegenerateTable] =
    useState<RestaurantTable | null>(null);
  const [confirmDeleteTable, setConfirmDeleteTable] =
    useState<RestaurantTable | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const baseUrlInfo = useMemo(() => getQrBaseUrlInfo(), []);

  const canDeleteTables =
    activeMembership?.role === UserRole.OWNER ||
    activeMembership?.role === UserRole.ADMIN;

  const qrModalTable = useMemo(
    () => tables.find((t) => t.id === qrModalTableId) ?? null,
    [tables, qrModalTableId]
  );

  if (restaurantLoading) {
    return <Loader label="Loading tables & QR workspace…" />;
  }

  if (!restaurant) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title="No restaurant selected"
          description="Create your restaurant first to set up dining tables and generate unique QR codes."
          action={
            <ButtonLink to={ROUTES.ONBOARDING} variant="primary">
              Create Restaurant
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const handleCopyLink = async (table: RestaurantTable) => {
    const url = getTableQrUrl(restaurant.slug, table.qrToken);
    if (!url) {
      toast.error(
        'Public URL required',
        'Set VITE_APP_URL to your deployed HTTPS URL before copying QR links.'
      );
      return;
    }
    const ok = await copyTableLink(url);
    if (ok) {
      toast.success('Table link copied.', `Table ${table.tableNumber} URL is ready to paste.`);
    } else {
      toast.error('Unable to copy link', 'Copy the URL manually from the QR preview.');
    }
  };

  const handleQuickDownload = async (table: RestaurantTable) => {
    const qrUrl = getTableQrUrl(restaurant.slug, table.qrToken);
    if (!qrUrl) {
      toast.error(
        'Public URL required',
        'Set VITE_APP_URL to your deployed HTTPS URL before downloading QR codes.'
      );
      return;
    }
    setDownloadingId(table.id);
    try {
      await downloadTableQrPng({
        restaurantSlug: restaurant.slug,
        restaurantName: restaurant.name,
        logoUrl: restaurant.logoUrl || undefined,
        tableNumber: table.tableNumber,
        tableName: table.tableName,
        qrUrl,
        primaryColor: restaurant.theme?.primaryColor || '#18181B',
      });
      toast.success('QR downloaded', `Table ${table.tableNumber} PNG card saved.`);
    } catch {
      toast.error('Download failed', 'Could not generate the QR PNG. Please try again.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePrintSingle = (table: RestaurantTable) => {
    if (!baseUrlInfo.isConfigured) {
      toast.error(
        'Public URL required',
        'Set VITE_APP_URL to your deployed HTTPS URL before printing QR codes.'
      );
      return;
    }
    setPrintTables([table]);
    setTimeout(() => triggerQrPrint(), 120);
  };

  const handleToggleActive = async (table: RestaurantTable) => {
    try {
      await toggleTableActive(table);
      toast.success(
        table.isActive ? `Table ${table.tableNumber} deactivated` : `Table ${table.tableNumber} activated`,
        table.isActive
          ? 'Scanning this QR will show the table as unavailable.'
          : 'This table QR is active and ready for guests.'
      );
    } catch (err) {
      toast.error(
        'Update failed',
        err instanceof Error ? err.message : 'Unable to update table status.'
      );
    }
  };

  const handleConfirmRegenerate = async () => {
    if (!confirmRegenerateTable) return;
    const target = confirmRegenerateTable;
    try {
      await rotateTableQr(target);
      toast.success(
        `Table ${target.tableNumber} QR regenerated`,
        'The previous QR code has been invalidated. Print or download the new QR.'
      );
      setConfirmRegenerateTable(null);
    } catch (err) {
      toast.error(
        'Regeneration failed',
        err instanceof Error ? err.message : 'Unable to regenerate QR token.'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTable) return;
    const target = confirmDeleteTable;
    try {
      await removeTable(target);
      if (qrModalTableId === target.id) {
        setQrModalTableId(null);
      }
      toast.success(`Table ${target.tableNumber} deleted`);
      setConfirmDeleteTable(null);
    } catch (err) {
      toast.error(
        'Delete failed',
        err instanceof Error ? err.message : 'Unable to delete this table.'
      );
    }
  };

  return (
    <>
      <div className="no-print space-y-6">
        {/* Page Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900">
              Tables &amp; QR
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              Create dining tables, generate opaque QR codes, and print table tent cards for{' '}
              <span className="font-medium text-zinc-800">{restaurant.name}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {tables.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setGridModalOpen(true)}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print All / QR Grid
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setBulkOpen(true)}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Bulk Create Tables
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setEditingTable(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Table
            </Button>
          </div>
        </div>

        {/* Public Base URL Banner */}
        {!baseUrlInfo.isConfigured ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p>
              <span className="font-semibold">Public deployment URL required for QR codes.</span>{' '}
              {baseUrlInfo.rejectedEnvUrl ? (
                <>
                  Blocked non-public <span className="font-mono font-medium">VITE_APP_URL</span> (
                  <span className="font-mono">{baseUrlInfo.rejectedEnvUrl}</span>).{' '}
                </>
              ) : null}
              First deploy the application and set your public URL as{' '}
              <span className="font-mono font-semibold">VITE_APP_URL</span> so mobile QR scans
              never point to <span className="font-mono">localhost</span>.
            </p>
          </div>
        ) : baseUrlInfo.source === 'origin' ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/90 px-4 py-3 text-xs text-zinc-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
            <p>
              {baseUrlInfo.rejectedEnvUrl ? (
                <>
                  Ignored local <span className="font-mono font-medium text-zinc-800">VITE_APP_URL</span> (
                  <span className="font-mono text-zinc-700">{baseUrlInfo.rejectedEnvUrl}</span>).{' '}
                </>
              ) : null}
              QR links are currently using your public domain{' '}
              <span className="font-mono font-medium text-zinc-800">
                {baseUrlInfo.baseUrl}
              </span>
              . Set <span className="font-mono font-medium text-zinc-800">VITE_APP_URL</span> to
              your permanent production URL so printed QR stickers stay consistent.
            </p>
          </div>
        ) : null}

        {/* Summary Stats */}
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <Card padding="sm">
            <p className="text-xs font-medium text-zinc-500">Total Tables</p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-zinc-900">
              {stats.totalTables}
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs font-medium text-zinc-500">Active Tables</p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-emerald-700">
              {stats.activeTables}
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs font-medium text-zinc-500">Inactive Tables</p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-zinc-700">
              {stats.inactiveTables}
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs font-medium text-zinc-500">QRs Generated</p>
            <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-zinc-900">
              {stats.qrsGenerated}
            </p>
          </Card>
        </div>

        {/* Search & Filter Toolbar */}
        {tables.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tables..."
                aria-label="Search tables"
                className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
            </div>

            <div
              className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1"
              role="tablist"
              aria-label="Filter tables by status"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(opt.value)}
                    className={`min-h-[34px] rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Loading / Error / Empty / Table List */}
        {loading ? (
          <Card>
            <div className="space-y-3 py-2">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-4 rounded-xl border border-zinc-100 p-3.5 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-lg bg-zinc-100" />
                    <div className="space-y-2">
                      <div className="h-4 w-24 rounded bg-zinc-100" />
                      <div className="h-3 w-36 rounded bg-zinc-100" />
                    </div>
                  </div>
                  <div className="h-8 w-28 rounded-lg bg-zinc-100" />
                </div>
              ))}
            </div>
          </Card>
        ) : error ? (
          <ErrorState
            title="Could not load tables"
            message={error}
            onRetry={() => void reload()}
          />
        ) : tables.length === 0 ? (
          <EmptyState
            icon={<QrCode className="h-5 w-5" />}
            title="No tables created yet."
            description="Create your first table and generate its QR code."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    setEditingTable(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Table
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setBulkOpen(true)}
                >
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  Bulk Create Tables
                </Button>
              </div>
            }
          />
        ) : filteredTables.length === 0 ? (
          <Card>
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-zinc-900">
                No matching tables found
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Try clearing your search or switching the status filter.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Reset Filters
              </Button>
            </div>
          </Card>
        ) : (
          <>
            {/* Desktop Table Layout */}
            <div className="hidden overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="px-5 py-3.5">Table</th>
                    <th className="px-4 py-3.5">QR Preview</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filteredTables.map((table) => {
                    const qrUrl = getTableQrUrl(restaurant.slug, table.qrToken);
                    const busy = mutatingId === table.id;
                    return (
                      <tr
                        key={table.id}
                        className="transition-colors hover:bg-zinc-50/50"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-zinc-900">
                            Table {table.tableNumber}
                          </div>
                          {table.tableName && (
                            <div className="mt-0.5 text-xs text-zinc-500">
                              {table.tableName}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => setQrModalTableId(table.id)}
                            className="inline-flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-white p-1.5 pr-3 text-left transition-colors hover:border-zinc-300 cursor-pointer"
                            title="Preview QR code"
                          >
                            <QrCodeImage
                              url={qrUrl}
                              alt={`Table ${table.tableNumber} QR`}
                              size={80}
                              className="h-11 w-11 rounded"
                            />
                            <span className="text-xs font-medium text-zinc-700">
                              View QR
                            </span>
                          </button>
                        </td>

                        <td className="px-4 py-3.5">
                          <Badge tone={table.isActive ? 'success' : 'neutral'}>
                            {table.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>

                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleCopyLink(table)}
                              title="Copy table menu link"
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy Link
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              loading={downloadingId === table.id}
                              onClick={() => void handleQuickDownload(table)}
                              title="Download branded PNG QR"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              Download
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => {
                                setEditingTable(table);
                                setFormOpen(true);
                              }}
                              title="Edit table"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              loading={busy}
                              onClick={() => void handleToggleActive(table)}
                              title={table.isActive ? 'Deactivate table' : 'Activate table'}
                            >
                              <Power className="h-3.5 w-3.5" aria-hidden="true" />
                              {table.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => setConfirmRegenerateTable(table)}
                              title="Regenerate QR token"
                            >
                              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                              Regenerate
                            </Button>
                            {canDeleteTables && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={busy}
                                onClick={() => setConfirmDeleteTable(table)}
                                aria-label={`Delete Table ${table.tableNumber}`}
                                title="Delete table"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5 text-red-600"
                                  aria-hidden="true"
                                />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Stacked Cards */}
            <div className="space-y-3 lg:hidden">
              {filteredTables.map((table) => {
                const qrUrl = getTableQrUrl(restaurant.slug, table.qrToken);
                const busy = mutatingId === table.id;
                return (
                  <Card key={table.id} padding="sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setQrModalTableId(table.id)}
                          className="shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 cursor-pointer"
                          aria-label={`Preview QR for Table ${table.tableNumber}`}
                        >
                          <QrCodeImage
                            url={qrUrl}
                            alt={`Table ${table.tableNumber} QR`}
                            size={80}
                            className="h-14 w-14"
                          />
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="font-display text-base font-bold text-zinc-900">
                              Table {table.tableNumber}
                            </h2>
                            <Badge tone={table.isActive ? 'success' : 'neutral'}>
                              {table.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          {table.tableName && (
                            <p className="mt-0.5 text-xs text-zinc-500">
                              {table.tableName}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => setQrModalTableId(table.id)}
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        View QR
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleCopyLink(table)}
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy Link
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={downloadingId === table.id}
                        onClick={() => void handleQuickDownload(table)}
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setEditingTable(table);
                          setFormOpen(true);
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        loading={busy}
                        onClick={() => void handleToggleActive(table)}
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        {table.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => setConfirmRegenerateTable(table)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Regenerate QR
                      </Button>
                      {canDeleteTables && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="col-span-2 text-red-600"
                          disabled={busy}
                          onClick={() => setConfirmDeleteTable(table)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete Table
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modals & Print Sheet */}
      <TableFormModal
        open={formOpen}
        editingTable={editingTable}
        existingTables={tables}
        onClose={() => {
          setFormOpen(false);
          setEditingTable(null);
        }}
        onSubmit={async (input) => {
          if (editingTable) {
            await editTable(editingTable, input);
            toast.success(`Table ${input.tableNumber} updated`);
          } else {
            await addTable(input);
            toast.success(
              `Table ${input.tableNumber} created`,
              'A unique QR code is ready to print or download.'
            );
          }
        }}
      />

      <BulkCreateTablesModal
        open={bulkOpen}
        existingTables={tables}
        onClose={() => setBulkOpen(false)}
        onSubmit={async (start, end) => {
          const result = await addTablesBulk(start, end);
          toast.success(
            `Created ${result.createdCount} ${
              result.createdCount === 1 ? 'table' : 'tables'
            }`,
            result.conflictMessage
              ? `${result.conflictMessage} Skipped duplicates.`
              : 'Unique QR codes generated for each table.'
          );
          return result;
        }}
      />

      <TableQrModal
        open={Boolean(qrModalTable)}
        table={qrModalTable}
        restaurant={restaurant}
        regenerating={Boolean(qrModalTable && mutatingId === qrModalTable.id)}
        onClose={() => setQrModalTableId(null)}
        onRequestPrintSingle={handlePrintSingle}
        onRequestRegenerate={(t) => setConfirmRegenerateTable(t)}
        onCopiedLink={() =>
          toast.success(
            'Table link copied.',
            qrModalTable
              ? `Table ${qrModalTable.tableNumber} URL copied to clipboard.`
              : undefined
          )
        }
        onCopyFailed={() =>
          toast.error('Unable to copy link', 'Copy the URL manually from the box above.')
        }
      />

      <PrintableQrSheet
        restaurant={restaurant}
        tables={tables}
        gridModalOpen={gridModalOpen}
        printTables={printTables}
        onCloseGridModal={() => setGridModalOpen(false)}
        onPrintSelectedTables={(list) => setPrintTables(list)}
      />

      <ConfirmDialog
        open={Boolean(confirmRegenerateTable)}
        title={
          confirmRegenerateTable
            ? `Regenerate QR for Table ${confirmRegenerateTable.tableNumber}?`
            : 'Regenerate QR?'
        }
        description="Regenerating this QR will invalidate the existing QR code."
        confirmLabel="Regenerate QR"
        destructive
        loading={Boolean(
          confirmRegenerateTable && mutatingId === confirmRegenerateTable.id
        )}
        onClose={() => setConfirmRegenerateTable(null)}
        onConfirm={() => void handleConfirmRegenerate()}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteTable)}
        title={
          confirmDeleteTable
            ? `Delete Table ${confirmDeleteTable.tableNumber}?`
            : 'Delete Table?'
        }
        description="Existing order history may reference this table. Deactivating the table instead is recommended if you want to keep its record."
        confirmLabel="Delete Table"
        destructive
        loading={Boolean(confirmDeleteTable && mutatingId === confirmDeleteTable.id)}
        onClose={() => setConfirmDeleteTable(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  );
}
