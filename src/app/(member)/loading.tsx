function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-white/[0.05] ${className}`} />;
}

export default function MemberLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Cargando pantalla">
      <div className="space-y-2">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-60" />
      </div>
      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-5">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-5 h-24 w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
