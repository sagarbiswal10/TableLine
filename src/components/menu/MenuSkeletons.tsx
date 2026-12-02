import { Card } from '../ui';

export function MenuDashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading menu">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} padding="md">
            <div className="h-3.5 w-24 rounded bg-zinc-200" />
            <div className="mt-3 h-8 w-14 rounded bg-zinc-200" />
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-3">
          <div className="h-5 w-28 rounded bg-zinc-200" />
          {[0, 1, 2].map((i) => (
            <Card key={i} padding="sm">
              <div className="h-4 w-32 rounded bg-zinc-200" />
              <div className="mt-2 h-3 w-20 rounded bg-zinc-100" />
            </Card>
          ))}
        </div>
        <div className="lg:col-span-8 space-y-3">
          <div className="h-10 w-full rounded-lg bg-zinc-200" />
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} padding="sm">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-lg bg-zinc-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-44 rounded bg-zinc-200" />
                  <div className="h-3 w-64 rounded bg-zinc-100" />
                </div>
                <div className="h-5 w-16 rounded bg-zinc-200" />
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ScanHistorySkeleton() {
  return (
    <div className="space-y-2.5 animate-pulse" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white px-4 py-3.5"
        >
          <div className="space-y-1.5">
            <div className="h-4 w-48 rounded bg-zinc-200" />
            <div className="h-3 w-32 rounded bg-zinc-100" />
          </div>
          <div className="h-6 w-20 rounded bg-zinc-200" />
        </div>
      ))}
    </div>
  );
}
