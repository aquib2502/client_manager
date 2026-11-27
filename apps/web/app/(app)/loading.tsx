/** Shown in the content area while a page's code loads; the sidebar stays where it is. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading page">
      <div className="border-b border-line-strong/40 bg-band/90">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center px-4 lg:min-h-20 lg:px-8">
          <div className="skeleton h-7 w-40 rounded-lg" />
        </div>
      </div>
      <div className="page space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-24" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="skeleton h-64" />
          <div className="skeleton h-64 lg:col-span-2" />
        </div>
      </div>
    </div>
  );
}
