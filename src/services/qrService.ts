import QRCode from 'qrcode';
import {
  buildPublicMenuUrl,
  buildTableQrUrl,
  isLocalhostUrl,
  resolvePublicBaseUrl,
  type ResolvedBaseUrlInfo,
} from '../utils/tableUtils';

export function getQrBaseUrlInfo(): ResolvedBaseUrlInfo {
  const envUrl = import.meta.env.VITE_APP_URL as string | undefined;
  const browserOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';
  return resolvePublicBaseUrl(envUrl, browserOrigin);
}

export function getTableQrUrl(restaurantSlug: string, qrToken: string): string {
  const { baseUrl } = getQrBaseUrlInfo();
  return buildTableQrUrl(restaurantSlug, qrToken, baseUrl);
}

export function getPublicMenuUrl(restaurantSlug: string): string {
  const { baseUrl } = getQrBaseUrlInfo();
  return buildPublicMenuUrl(restaurantSlug, baseUrl);
}

function assertPublicQrUrl(url: string): string {
  const clean = (url || '').trim();
  if (!clean || isLocalhostUrl(clean)) {
    throw new Error(
      'Public deployment URL required. Set VITE_APP_URL to your deployed HTTPS URL (never localhost or 127.0.0.1).'
    );
  }
  return clean;
}

/**
 * Renders a high-contrast, scannable QR code PNG data URL with a generous quiet zone.
 */
export async function generateQrDataUrl(
  url: string,
  width: number = 640
): Promise<string> {
  const safeUrl = assertPublicQrUrl(url);
  return QRCode.toDataURL(safeUrl, {
    width,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
}

/**
 * Renders a vector SVG string of the QR code suitable for crisp print and SVG export.
 */
export async function generateQrSvgString(url: string): Promise<string> {
  const safeUrl = assertPublicQrUrl(url);
  return QRCode.toString(safeUrl, {
    type: 'svg',
    margin: 4,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
}

function triggerFileDownload(blobOrDataUrl: Blob | string, filename: string): void {
  const link = document.createElement('a');
  let objectUrl: string | null = null;

  if (typeof blobOrDataUrl === 'string') {
    link.href = blobOrDataUrl;
  } else {
    objectUrl = URL.createObjectURL(blobOrDataUrl);
    link.href = objectUrl;
  }

  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

function loadCorsImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface DownloadTableQrPngOptions {
  restaurantSlug: string;
  restaurantName: string;
  logoUrl?: string;
  tableNumber: number;
  tableName?: string;
  qrUrl: string;
  primaryColor?: string;
}

/**
 * Composes a high-resolution (1024×1340) print-ready branded QR stand card PNG and triggers download.
 * Never places graphics over the QR matrix and maintains generous white quiet zone for scanning.
 */
export async function downloadTableQrPng(
  options: DownloadTableQrPngOptions
): Promise<void> {
  const qrDataUrl = await generateQrDataUrl(options.qrUrl, 760);
  const safeSlug = options.restaurantSlug.replace(/[^a-z0-9-]+/gi, '-').toLowerCase() || 'menu';
  const fileName = `${safeSlug}-table-${options.tableNumber}-qr.png`;

  if (typeof document === 'undefined') return;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1340;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      triggerFileDownload(qrDataUrl, fileName);
      return;
    }

    // Crisp white print background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle framing border
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

    // Top accent bar using restaurant brand color
    ctx.fillStyle = options.primaryColor || '#18181B';
    ctx.fillRect(36, 36, canvas.width - 72, 16);

    let cursorY = 108;

    // Optional Restaurant Logo
    if (options.logoUrl) {
      const logoImg = await loadCorsImage(options.logoUrl);
      if (logoImg) {
        const logoSize = 96;
        const logoX = (canvas.width - logoSize) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(logoX, cursorY, logoSize, logoSize, 20);
        ctx.clip();
        ctx.drawImage(logoImg, logoX, cursorY, logoSize, logoSize);
        ctx.restore();
        cursorY += logoSize + 28;
      }
    }

    // Restaurant Name
    ctx.fillStyle = '#18181B';
    ctx.font = '700 42px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(options.restaurantName.slice(0, 38), canvas.width / 2, cursorY);
    cursorY += 66;

    // Table Number Heading
    ctx.fillStyle = options.primaryColor || '#18181B';
    ctx.font = '800 56px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(`TABLE ${options.tableNumber}`, canvas.width / 2, cursorY);
    cursorY += 70;

    if (options.tableName && options.tableName.trim()) {
      ctx.fillStyle = '#52525B';
      ctx.font = '500 28px "DM Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText(options.tableName.trim().slice(0, 42), canvas.width / 2, cursorY);
      cursorY += 46;
    }

    // Load and draw high-res QR code with clean white quiet zone
    const qrImg = await loadCorsImage(qrDataUrl);
    if (qrImg) {
      const qrSize = 720;
      const qrX = (canvas.width - qrSize) / 2;
      const qrY = Math.max(cursorY + 20, 390);
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // Footer instruction
      ctx.fillStyle = '#27272A';
      ctx.font = '600 32px "DM Sans", system-ui, -apple-system, sans-serif';
      ctx.fillText('Scan to view menu', canvas.width / 2, qrY + qrSize + 36);
    }

    const composedDataUrl = canvas.toDataURL('image/png');
    triggerFileDownload(composedDataUrl, fileName);
  } catch {
    // Clean fallback to pure high-res QR PNG
    triggerFileDownload(qrDataUrl, fileName);
  }
}

export async function downloadTableQrSvg(options: {
  restaurantSlug: string;
  tableNumber: number;
  qrUrl: string;
}): Promise<void> {
  const svgString = await generateQrSvgString(options.qrUrl);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const safeSlug = options.restaurantSlug.replace(/[^a-z0-9-]+/gi, '-').toLowerCase() || 'menu';
  triggerFileDownload(blob, `${safeSlug}-table-${options.tableNumber}-qr.svg`);
}

export async function copyTableLink(url: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function triggerQrPrint(): void {
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
  }
}
