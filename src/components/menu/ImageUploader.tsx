import { useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { IMAGE_UPLOAD_CONSTRAINTS } from '../../constants/defaults';
import { validateImageUploadFile } from '../../utils/menuHelpers';
import { mapFirebaseError } from '../../utils/errorMapper';
import { Button } from '../ui';

export interface ImageUploaderProps {
  label?: string;
  imageUrl: string;
  onChange: (nextUrl: string) => void;
  onUploadFile: (file: File, onProgress: (percent: number) => void) => Promise<string>;
  helperText?: string;
  disabled?: boolean;
}

export function ImageUploader({
  label = 'Image',
  imageUrl,
  onChange,
  onUploadFile,
  helperText = 'JPG, PNG, or WEBP up to 5 MB.',
  disabled = false,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    const validation = validateImageUploadFile(file);
    if (!validation.valid) {
      setError(validation.error || 'Invalid image file.');
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const downloadUrl = await onUploadFile(file, (pct) => setProgress(pct));
      onChange(downloadUrl);
    } catch (err) {
      const mapped = mapFirebaseError(
        err,
        'Image upload failed. Please check your connection and Firebase Storage rules.'
      );
      setError(mapped.message);
    } finally {
      setUploading(false);
      setProgress(0);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-zinc-800">{label}</span>
        {imageUrl && !uploading && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setError(null);
              onChange('');
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove image
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_UPLOAD_CONSTRAINTS.ACCEPT_ATTR}
        disabled={disabled || uploading}
        onChange={(e) => void handleFileSelected(e.target.files?.[0])}
        className="sr-only"
        aria-label={label}
      />

      {imageUrl ? (
        <div className="flex items-center gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
          <img
            src={imageUrl}
            alt="Uploaded preview"
            className="h-20 w-20 rounded-lg object-cover border border-zinc-200 bg-white shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-medium text-zinc-700 truncate">Image uploaded</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={disabled || uploading}
              onClick={() => inputRef.current?.click()}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Replace image
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          className="w-full rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 px-4 py-5 text-center transition-colors hover:border-emerald-700/60 hover:bg-emerald-50/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-sm font-medium text-zinc-900">
            {uploading ? `Uploading image… ${progress}%` : 'Click to upload image'}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">{helperText}</p>
        </button>
      )}

      {uploading && (
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
            <div
              className="h-full bg-emerald-700 transition-all duration-150"
              style={{ width: `${Math.max(progress, 8)}%` }}
            />
          </div>
          <p className="font-mono text-xs text-zinc-500 tabular-nums">
            Uploading… {progress}%
          </p>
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
