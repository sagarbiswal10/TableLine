export function CustomerMenuSkeleton() {
  return (
    <div
      className="min-h-screen bg-[#FAFAF9] text-zinc-900"
      aria-busy="true"
      aria-label="Loading restaurant menu"
    >
      {/* Header skeleton */}
      <div className="h-14 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 animate-pulse rounded-lg bg-zinc-200" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-32 animate-pulse rounded bg-zinc-200" />
              <div className="h-2.5 w-16 animate-pulse rounded bg-zinc-100" />
            </div>
          </div>
          <div className="h-9 w-20 animate-pulse rounded-xl bg-zinc-200" />
        </div>
      </div>

      {/* Hero skeleton */}
      <div className="h-44 w-full animate-pulse bg-zinc-200 sm:h-56" />

      {/* Search + Category + Grid skeleton */}
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div className="h-11 w-full animate-pulse rounded-xl bg-zinc-200" />

        <div className="flex gap-2 overflow-hidden">
          {[80, 110, 96, 120, 88].map((w, idx) => (
            <div
              key={idx}
              className="h-10 shrink-0 animate-pulse rounded-xl bg-zinc-200"
              style={{ width: `${w}px` }}
            />
          ))}
        </div>

        <div className="space-y-3">
          <div className="h-5 w-40 animate-pulse rounded bg-zinc-200" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((card) => (
              <div
                key={card}
                className="flex gap-4 rounded-2xl border border-zinc-200 bg-white p-4"
              >
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-200" />
                  <div className="h-3 w-full animate-pulse rounded bg-zinc-100" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-zinc-100" />
                  <div className="flex items-center justify-between pt-2">
                    <div className="h-4 w-16 animate-pulse rounded bg-zinc-200" />
                    <div className="h-8 w-20 animate-pulse rounded-lg bg-zinc-200" />
                  </div>
                </div>
                <div className="h-24 w-24 shrink-0 animate-pulse rounded-xl bg-zinc-200" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
