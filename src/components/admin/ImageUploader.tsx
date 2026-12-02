import { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { validateBrandingImageFile } from '../../utils/imageCompression';
import { Button } from '../ui';

export interface ImageUploaderProps {
  label: string;
  currentLabel: string;
  helperText: string;
  imageUrl: string;
  aspect: 'square' | 'wide';
  uploading: boolean;
  progress: number;
  onUpload: (file: File) => Promise<void>;
  onRemove: () => void;
}

export function ImageUploader({
  label,
  currentLabel,
  helperText,
  imageUrl,
  aspect,
  uploading,
  progress,
  onUpload,
  onRemove,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    const check = validateBrandingImageFile(file);
    if (!check.valid) {
      setError(check.error || 'Please upload a JPG, PNG or WEBP image.');
      return;
    }

    setError(null);
    setPreviewFailed(false);
    try {
      await onUpload(file);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload image. Please try again.'
      );
    }
  };

  const triggerPicker = () => {
    inputRef.current?.click();
  };

  const hasValidImage = Boolean(imageUrl) && !previewFailed;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-zinc-900">{label}</span>
        <span className="text-xs text-zinc-500">JPG, PNG, WEBP · Max 5 MB</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleFileChange(e)}
        className="sr-only"
        aria-label={label}
      />

      {hasValidImage ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-600">{currentLabel}</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={uploading}
                onClick={triggerPicker}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploading}
                onClick={() => {
                  setError(null);
                  onRemove();
                }}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
              >
                Remove
              </Button>
            </div>
          </div>

          {aspect === 'square' ? (
            <div className="flex items-center gap-4">
              <img
                src={imageUrl}
                alt={currentLabel}
                onError={() => setPreviewFailed(true)}
                className="h-20 w-20 rounded-xl border border-zinc-200 bg-white object-cover shadow-xs"
              />
              <p className="text-xs text-zinc-500 leading-relaxed">{helperText}</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="aspect-[16/7] w-full overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <img
                  src={imageUrl}
                  alt={currentLabel}
                  onError={() => setPreviewFailed(true)}
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="text-xs text-zinc-500">{helperText}</p>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={triggerPicker}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50/50 px-4 py-6 text-center transition-colors hover:border-emerald-700/60 hover:bg-emerald-50/30 disabled:opacity-60 cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-medium text-zinc-900">
              {uploading ? `Uploading… ${progress}%` : `Upload ${label}`}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">{helperText}</p>
          </div>
        </button>
      )}

      {uploading && (
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-emerald-700 transition-all duration-150"
            style={{ width: `${Math.max(8, progress)}%` }}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
