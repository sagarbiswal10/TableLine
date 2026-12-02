import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Bell, CheckCircle2, Volume2 } from 'lucide-react';
import { Badge, Button, Card } from '../../ui';
import { useRestaurantSettings } from '../../../hooks/useRestaurantSettings';
import { useToast } from '../../../hooks/useToast';
import { readLocalSoundPreference } from '../../../services/settingsService';
import type {
  NotificationSettings as NotificationSettingsModel,
  Restaurant,
} from '../../../types/models';

export interface NotificationSettingsProps {
  restaurant: Restaurant;
  onDirtyChange: (dirty: boolean) => void;
}

function playTestChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore autoplay or Web Audio restrictions
  }
}

export function NotificationSettings({
  restaurant,
  onDirtyChange,
}: NotificationSettingsProps) {
  const { saveNotifications, saving } = useRestaurantSettings();
  const toast = useToast();

  const supportsBrowserNotif =
    typeof window !== 'undefined' && 'Notification' in window;
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    supportsBrowserNotif ? window.Notification.permission : 'unsupported'
  );

  const initialSettings = useMemo<NotificationSettingsModel>(() => {
    const storedSound = readLocalSoundPreference(
      restaurant.notificationSettings?.newOrderSound ?? true
    );
    return {
      newOrderSound: storedSound,
      browserNotifications: restaurant.notificationSettings?.browserNotifications ?? false,
      orderStatusNotifications:
        restaurant.notificationSettings?.orderStatusNotifications ?? true,
    };
  }, [restaurant.restaurantId, restaurant.notificationSettings]);

  const [form, setForm] = useState<NotificationSettingsModel>(initialSettings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setForm(initialSettings);
  }, [restaurant.restaurantId]);

  const isDirty = useMemo(() => {
    return (
      form.newOrderSound !== initialSettings.newOrderSound ||
      form.browserNotifications !== initialSettings.browserNotifications ||
      form.orderStatusNotifications !== initialSettings.orderStatusNotifications
    );
  }, [form, initialSettings]);

  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  const handleToggleBrowserNotifications = async () => {
    setSavedNotice(false);
    if (!form.browserNotifications && supportsBrowserNotif) {
      if (window.Notification.permission === 'default') {
        try {
          const result = await window.Notification.requestPermission();
          setBrowserPermission(result);
          if (result !== 'granted') {
            toast.info(
              'Permission not granted',
              'Enable browser notifications in your browser settings to receive desktop alerts.'
            );
            return;
          }
        } catch {
          // Proceed with toggle state gracefully
        }
      } else if (window.Notification.permission === 'denied') {
        setBrowserPermission('denied');
        toast.info(
          'Notifications blocked by browser',
          'Allow notifications for this site in your browser address bar settings.'
        );
        return;
      }
    }
    setForm((prev) => ({ ...prev, browserNotifications: !prev.browserNotifications }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSavedNotice(false);

    try {
      await saveNotifications(form);
      setSavedNotice(true);
      onDirtyChange(false);
      toast.success(
        'Saved successfully',
        'Notification settings synced across Orders and Kitchen Display.'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to save notification settings.';
      setSubmitError(message);
      toast.error('Save failed', message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">Notifications & Alerts</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Manage sound alerts and desktop notifications for incoming dine-in orders.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {submitError}
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <Bell className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Order Alert Preferences
        </div>

        <div className="divide-y divide-zinc-100">
          {/* New Order Sound — synchronized with Prompt 6 Orders & KDS */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-zinc-900">New Order Sound</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={<Volume2 className="h-3.5 w-3.5" />}
                  onClick={playTestChime}
                >
                  Test Sound
                </Button>
              </div>
              <p className="text-xs text-zinc-500">
                Play an audio chime on the Orders board and Kitchen Display when a new order arrives.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.newOrderSound}
              aria-label="New Order Sound"
              onClick={() => {
                setSavedNotice(false);
                setForm((prev) => ({ ...prev, newOrderSound: !prev.newOrderSound }));
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.newOrderSound ? 'bg-emerald-700' : 'bg-zinc-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  form.newOrderSound ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Browser Notifications */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-zinc-900">Browser Notifications</p>
                {browserPermission === 'granted' && <Badge tone="success">Allowed</Badge>}
                {browserPermission === 'denied' && <Badge tone="danger">Blocked</Badge>}
                {browserPermission === 'unsupported' && <Badge tone="neutral">Unsupported</Badge>}
              </div>
              <p className="text-xs text-zinc-500">
                Show system notifications on this device when new orders arrive while the tab is in the background.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.browserNotifications}
              aria-label="Browser Notifications"
              disabled={!supportsBrowserNotif}
              onClick={() => void handleToggleBrowserNotifications()}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                form.browserNotifications ? 'bg-emerald-700' : 'bg-zinc-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  form.browserNotifications ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Order Status Notifications */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-900">Order Status Notifications</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Display in-app toast alerts when orders transition to Ready or are cancelled by guests.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.orderStatusNotifications}
              aria-label="Order Status Notifications"
              onClick={() => {
                setSavedNotice(false);
                setForm((prev) => ({
                  ...prev,
                  orderStatusNotifications: !prev.orderStatusNotifications,
                }));
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.orderStatusNotifications ? 'bg-emerald-700' : 'bg-zinc-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  form.orderStatusNotifications ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </Card>

      {/* Explicit Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-4">
        <div className="text-sm">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Saved successfully
            </span>
          ) : isDirty ? (
            <span className="text-amber-700 font-medium">You have unsaved changes.</span>
          ) : (
            <span className="text-zinc-500">All changes saved.</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => setForm(initialSettings)}
            >
              Discard
            </Button>
          )}
          <Button type="submit" variant="primary" loading={saving} disabled={!isDirty && !saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </form>
  );
}
