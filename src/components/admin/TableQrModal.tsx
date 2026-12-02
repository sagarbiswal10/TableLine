import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import type { Restaurant, RestaurantTable } from '../../types/models';
import {
  copyTableLink,
  downloadTableQrPng,
  downloadTableQrSvg,
  getTableQrUrl,
} from '../../services/qrService';
import { Badge, Button, Modal } from '../ui';
import { QrCodeImage } from './QrCodeImage';

export interface TableQrModalProps {
  open: boolean;
  table: RestaurantTable | null;
  restaurant: Restaurant;
  regenerating: boolean;
  onClose: () => void;
  onRequestPrintSingle: (table: RestaurantTable) => void;
  onRequestRegenerate: (table: RestaurantTable) => void;
  onCopiedLink: () => void;
  onCopyFailed: () => void;
}

export function TableQrModal({
  open,
  table,
  restaurant,
  regenerating,
  onClose,
  onRequestPrintSingle,
  onRequestRegenerate,
  onCopiedLink,
  onCopyFailed,
}: TableQrModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [downloadingSvg, setDownloadingSvg] = useState(false);

  if (!table) return null;

  const qrUrl = getTableQrUrl(restaurant.slug, table.qrToken);
  const hasPublicQrUrl = Boolean(qrUrl);
  const primaryColor = restaurant.theme?.primaryColor || '#18181B';

  const handleCopy = async () => {
    if (!hasPublicQrUrl) {
      onCopyFailed();
      return;
    }
    const ok = await copyTableLink(qrUrl);
    if (ok) {
      setCopied(true);
      onCopiedLink();
      setTimeout(() => setCopied(false), 2000);
    } else {
      onCopyFailed();
    }
  };

  const handleDownloadPng = async () => {
    if (!hasPublicQrUrl) return;
    setDownloadingPng(true);
    try {
      await downloadTableQrPng({
        restaurantSlug: restaurant.slug,
        restaurantName: restaurant.name,
        logoUrl: restaurant.logoUrl || undefined,
        tableNumber: table.tableNumber,
        tableName: table.tableName,
        qrUrl,
        primaryColor,
      });
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleDownloadSvg = async () => {
    if (!hasPublicQrUrl) return;
    setDownloadingSvg(true);
    try {
      await downloadTableQrSvg({
        restaurantSlug: restaurant.slug,
        tableNumber: table.tableNumber,
        qrUrl,
      });
    } finally {
      setDownloadingSvg(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Table ${table.tableNumber} QR Code`}
      description="Guests can scan this code to open your menu directly at this table."
      size="md"
    >
      <div className="space-y-5">
        {/* Branded Printable Card Preview */}
        <div className="mx-auto max-w-xs overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="h-2 w-full" style={{ backgroundColor: primaryColor }} />
          <div className="flex flex-col items-center px-6 py-6 text-center">
            {restaurant.logoUrl && (
              <img
                src={restaurant.logoUrl}
                alt={`${restaurant.name} logo`}
                className="mb-3 h-12 w-12 rounded-xl border border-zinc-200 object-cover"
              />
            )}
            <p className="text-sm font-semibold text-zinc-900">{restaurant.name}</p>
            <p
              className="mt-1 text-2xl font-extrabold tracking-tight"
              style={{ color: primaryColor }}
            >
              TABLE {table.tableNumber}
            </p>
            {table.tableName && (
              <p className="mt-0.5 text-xs font-medium text-zinc-500">
                {table.tableName}
              </p>
            )}

            <div className="mt-4 w-56 rounded-xl border border-zinc-100 bg-white p-2">
              <QrCodeImage
                url={qrUrl}
                alt={`QR code for ${restaurant.name} Table ${table.tableNumber}`}
                size={240}
                className="h-52 w-52"
              />
            </div>

            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-zinc-700">
              Scan to view menu
            </p>
            {!table.isActive && (
              <div className="mt-2">
                <Badge tone="warning">Table Inactive</Badge>
              </div>
            )}
          </div>
        </div>

        {/* Shareable URL display */}
        {hasPublicQrUrl ? (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Table Menu URL
            </p>
            <p className="mt-1 truncate font-mono text-xs text-zinc-800" title={qrUrl}>
              {qrUrl}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
            <p className="font-semibold">Public deployment URL required</p>
            <p className="mt-1 leading-relaxed text-amber-800">
              QR codes cannot use <span className="font-mono">localhost</span> or{' '}
              <span className="font-mono">127.0.0.1</span>. Deploy the app and set your
              public URL as <span className="font-mono font-semibold">VITE_APP_URL</span>.
            </p>
          </div>
        )}

        {/* Primary Export Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="primary"
            disabled={!hasPublicQrUrl}
            onClick={() => onRequestPrintSingle(table)}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print QR
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!hasPublicQrUrl}
            loading={downloadingPng}
            onClick={() => void handleDownloadPng()}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PNG
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!hasPublicQrUrl}
            loading={downloadingSvg}
            onClick={() => void handleDownloadSvg()}
          >
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
            Download SVG
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!hasPublicQrUrl}
            onClick={() => void handleCopy()}
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy Link'}
          </Button>
        </div>

        {/* Security Action: Regenerate Token */}
        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-zinc-900">Rotate QR code</p>
            <p className="text-xs text-zinc-500">
              Invalidate the current QR sticker and generate a fresh token.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={regenerating}
            onClick={() => onRequestRegenerate(table)}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Regenerate QR
          </Button>
        </div>
      </div>
    </Modal>
  );
}
