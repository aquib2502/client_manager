import { Car } from "../../../components/icons";
import { AppHeader } from "../../../components/AppHeader";

export default function Page() {
  return (
    <>
      <AppHeader title="Deals" subtitle="Vehicle deals, expenses and profit." />
      <div className="page enter">
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
            <Car size={28} aria-hidden />
          </span>
          <h2 className="text-lg font-bold text-ink">Deals are on the way</h2>
          <p className="max-w-sm text-sm text-muted">
            Coming in Phase 6: vehicle deals, expenses and profit.
          </p>
        </div>
      </div>
    </>
  );
}
