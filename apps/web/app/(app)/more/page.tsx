import { ExportCard } from "../../../components/ExportCard";
import { ImportCard } from "../../../components/ImportCard";
import { LogoutButton } from "../../../components/LogoutButton";
import { PageHeader } from "../../../components/PageHeader";
import { WindowSetting } from "../../../components/WindowSetting";

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" note="Settings, Excel import and export." />
      <div className="space-y-4 px-4">
        <ImportCard />
        <ExportCard />
        <WindowSetting />
        <LogoutButton />
      </div>
    </>
  );
}
