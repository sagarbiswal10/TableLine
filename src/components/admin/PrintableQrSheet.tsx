import { Printer } from 'lucide-react';
import type { Restaurant, RestaurantTable } from '../../types/models';
import {
  getQrBaseUrlInfo,
  getTableQrUrl,
  triggerQrPrint,
} from '../../services/qrService';
import { Badge, Button, Modal } from '../ui';
import { QrCodeImage } from './QrCodeImage';

export interface PrintableQrSheetProps {
  restaurant: Restaurant;
  tables: RestaurantTable[];
  gridModalOpen: boolean;
  printTables: RestaurantTable[];
  onCloseGridModal: () => void;
  onPrintSelectedTables: (tables: RestaurantTable[]) => void;
}

function BrandedQrStandCard({
  restaurant,
  table,
  compact = false,
}: {
  restaurant: Restaurant;
  table: RestaurantTable;
  compact?: boolean;
}) {
  const qrUrl = getTableQrUrl(restaurant.slug, table.qrToken);
  const primaryColor = restaurant.theme?.primaryColor || '#18181B';

  return (
    <div className="print-card-avoid-break overflow-hidden rounded-2xl border border-zinc-200 bg-white">
      <div className="h-2 w-full" style={{ backgroundColor: primaryColor }} />
      <div
        className={`flex flex-col items-center text-center ${
          compact ? 'px-4 py-4' : 'px-6 py-7'
        }`}
      >
        {restaurant.logoUrl && (
          <img
            src={restaurant.logoUrl}
            alt={`${restaurant.name} logo`}
            className={`mb-2 rounded-lg border border-zinc-200 object-cover ${
              compact ? 'h-9 w-9' : 'h-12 w-12'
            }`}
          />
        )}
        <p
          className={`font-semibold text-zinc-900 ${
            compact ? 'text-xs' : 'text-sm'
          }`}
        >
          {restaurant.name}
        </p>
        <p
          className={`mt-1 font-extrabold tracking-tight ${
            compact ? 'text-lg' : 'text-2xl'
          }`}
          style={{ color: primaryColor }}
        >
          TABLE {table.tableNumber}
        </p>
        {table.tableName && (
          <p className="mt-0.5 text-xs text-zinc-500">{table.tableName}</p>
        )}
        <div
          className={`mt-3 rounded-xl border border-zinc-100 bg-white p-1.5 ${
            compact ? 'w-36' : 'w-56'
          }`}
        >
          <QrCodeImage
            url={qrUrl}
            alt={`QR code for ${restaurant.name} Table ${table.tableNumber}`}
            size={compact ? 180 : 280}
            className={compact ? 'h-32 w-32' : 'h-52 w-52'}
          />
        </div>
        <p
          className={`mt-2.5 font-semibold uppercase tracking-wider text-zinc-700 ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          Scan to view menu
        </p>
      </div>
    </div>
  );
}

/**
 * Renders both:
 * 1. An interactive QR Grid preview modal ("Print All / QR Grid") for admins.
 * 2. A dedicated `.print-only` print sheet rendered cleanly via `@media print` with no window.open popups.
 */
export function PrintableQrSheet({
  restaurant,
  tables,
  gridModalOpen,
  printTables,
  onCloseGridModal,
  onPrintSelectedTables,
}: PrintableQrSheetProps) {
  const activeTables = tables.filter((t) => t.isActive);
  const gridTables = activeTables.length > 0 ? activeTables : tables;
  const { isConfigured } = getQrBaseUrlInfo();

  return (
    <>
      <Modal
        open={gridModalOpen}
        onClose={onCloseGridModal}
        title="QR Code Print Sheet"
        description={`Ready to print ${gridTables.length} ${
          gridTables.length === 1 ? 'table card' : 'table cards'
        } in a high-contrast grid layout.`}
        size="lg"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={onCloseGridModal}>
              Close
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={gridTables.length === 0 || !isConfigured}
              onClick={() => {
                onPrintSelectedTables(gridTables);
                setTimeout(() => triggerQrPrint(), 120);
              }}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print {gridTables.length === 1 ? 'Card' : `All (${gridTables.length})`}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {!isConfigured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              First deploy the application and set your public deployment URL as{' '}
              <span className="font-mono font-semibold">VITE_APP_URL</span> before
              printing QR codes.
            </div>
          )}
          {activeTables.length < tables.length && activeTables.length > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
              <span>
                Showing active tables only ({activeTables.length} of {tables.length}).
              </span>
              <Badge tone="neutral">Active only</Badge>
            </div>
          )}

          <div className="grid max-h-[60vh] grid-cols-1 gap-4 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {gridTables.map((table) => (
              <BrandedQrStandCard
                key={table.id}
                restaurant={restaurant}
                table={table}
                compact
              />
            ))}
          </div>
        </div>
      </Modal>

      {/* Dedicated print-only sheet (hidden on screen, shown in @media print) */}
      <div className="print-only" aria-hidden="true">
        <div
          className={
            printTables.length === 1
              ? 'mx-auto max-w-md pt-6'
              : 'grid grid-cols-2 gap-6 p-4'
          }
        >
          {printTables.map((table) => (
            <BrandedQrStandCard
              key={table.id}
              restaurant={restaurant}
              table={table}
              compact={printTables.length > 1}
            />
          ))}
        </div>
      </div>
    </>
  );
}
