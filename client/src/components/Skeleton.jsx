export function SkeletonCard() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton h-52 w-full !rounded-none" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-6 w-3/4" />
        <div className="skeleton h-8 w-1/2" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-10 w-full" />
      </div>
    </div>
  );
}
export function SkeletonText({ lines = 3 }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="skeleton h-4 w-full" style={{ width: `${100 - i * 12}%` }} />)}
    </div>
  );
}
