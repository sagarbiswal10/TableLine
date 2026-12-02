import { Check, Copy, Info, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card } from '../../ui';
import { useRestaurantStatus } from '../../../hooks/useRestaurantStatus';
import type { Restaurant } from '../../../types/models';

export interface AdvancedSettingsProps {
  restaurant: Restaurant;
}

const APP_VERSION = 'v1.7.0';

function formatCreatedDate(createdAt: Restaurant['createdAt']): string {
  if (!createdAt) return 'Not available';
  try {
    const date = typeof createdAt.toDate === 'function' ? createdAt.toDate() : null;
    if (!date) return 'Not available';
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return 'Not available';
  }
}

export function AdvancedSettings({ restaurant }: AdvancedSettingsProps) {
  const status = useRestaurantStatus(restaurant);
  const [copied, setCopied] = useState(false);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(restaurant.restaurantId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">Advanced & Workspace Metadata</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Read-only workspace identifiers and operational health for support and auditing.
        </p>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <Info className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Workspace Information
        </div>

        <dl className="divide-y divide-zinc-100 text-sm">
          <div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-zinc-500">Restaurant ID</dt>
            <dd className="flex items-center gap-2">
              <code className="rounded-md bg-zinc-100 px-2.5 py-1 font-mono text-xs text-zinc-800">
                {restaurant.restaurantId}
              </code>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                onClick={() => void handleCopyId()}
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </dd>
          </div>

          <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-zinc-500">Public Menu Route</dt>
            <dd className="font-mono text-xs text-zinc-800">/menu/{restaurant.slug}</dd>
          </div>

          <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-zinc-500">Created Date</dt>
            <dd className="font-medium text-zinc-900">
              {formatCreatedDate(restaurant.createdAt)}
            </dd>
          </div>

          <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-zinc-500">Platform Version</dt>
            <dd className="font-mono text-xs font-medium text-zinc-800">{APP_VERSION}</dd>
          </div>

          <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-zinc-500">Storefront Publication</dt>
            <dd>
              <Badge tone={restaurant.isPublished ? 'success' : 'neutral'}>
                {restaurant.isPublished ? 'Published' : 'Unpublished Draft'}
              </Badge>
            </dd>
          </div>

          <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-zinc-500">System & Ordering Status</dt>
            <dd className="flex items-center gap-2">
              <Badge
                tone={
                  status.orderingStatus === 'PAUSED'
                    ? 'warning'
                    : status.restaurantStatus === 'OPEN'
                    ? 'success'
                    : 'danger'
                }
              >
                {status.orderingStatus === 'PAUSED' ? 'PAUSED' : status.restaurantStatus}
              </Badge>
            </dd>
          </div>
        </dl>
      </Card>

      <Card padding="md" className="bg-zinc-50 border-zinc-200">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-zinc-600 leading-relaxed">
            <p className="font-semibold text-zinc-900">Tenant Data Isolation Active</p>
            <p className="mt-1">
              All menus, tables, orders, staff accounts, and activity logs are strictly scoped to
              this restaurant ID and protected by role-based Firestore security rules. Destructive
              workspace deletion is disabled to prevent accidental loss of historical order records.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
