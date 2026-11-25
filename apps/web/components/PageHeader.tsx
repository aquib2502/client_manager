export function PageHeader({ title, note }: { title: string; note: string }) {
  return (
    <>
      <header className="bg-navy px-4 py-4 text-white">
        <h1 className="text-xl font-bold">{title}</h1>
      </header>
      <p className="p-4 text-sm text-slate-500">{note}</p>
    </>
  );
}
