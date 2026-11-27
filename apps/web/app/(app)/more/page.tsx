import { AppHeader } from "../../../components/AppHeader";
import { ExportCard } from "../../../components/ExportCard";
import { ImportCard } from "../../../components/ImportCard";
import { LogoutButton } from "../../../components/LogoutButton";
import { WindowSetting } from "../../../components/WindowSetting";

export default function MorePage() {
  return (
    <>
      <AppHeader title="More" subtitle="Settings, Excel import and export." />
      <div className="page enter space-y-4">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <ImportCard />
          <div className="grid gap-4">
            <ExportCard />
            <WindowSetting />
          </div>
        </div>
        <div className="max-w-sm pt-2">
          <LogoutButton />
        </div>
      </div>
    </>
  );
}
