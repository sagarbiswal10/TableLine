import { useEffect, useState } from 'react';
import { generateQrDataUrl } from '../../services/qrService';
import { isLocalhostUrl } from '../../utils/tableUtils';

export interface QrCodeImageProps {
  url: string;
  alt: string;
  size?: number;
  className?: string;
}

export function QrCodeImage({
  url,
  alt,
  size = 320,
  className = '',
}: QrCodeImageProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const isPublicUrlValid = Boolean(url && url.trim() && !isLocalhostUrl(url));

  useEffect(() => {
    if (!isPublicUrlValid) {
      setDataUrl(null);
      setError(false);
      return;
    }

    let cancelled = false;
    setDataUrl(null);
    setError(false);

    void generateQrDataUrl(url, Math.max(size * 2, 320))
      .then((result) => {
        if (!cancelled) setDataUrl(result);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [url, size, isPublicUrlValid]);

  if (!isPublicUrlValid) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 p-2 text-center text-[11px] font-medium leading-snug text-amber-800 ${className}`}
        role="status"
      >
        Set VITE_APP_URL
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-3 text-center text-xs text-red-700 ${className}`}
        role="alert"
      >
        Unable to render QR
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-center text-[11px] font-medium text-zinc-500 animate-pulse ${className}`}
        aria-busy="true"
      >
        Generating QR…
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      className={`block bg-white object-contain ${className}`}
    />
  );
}
