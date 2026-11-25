import { LogoutButton } from "../../../components/LogoutButton";
import { PageHeader } from "../../../components/PageHeader";
import { WindowSetting } from "../../../components/WindowSetting";

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" note="Excel import/export arrives in a later phase." />
      <div className="space-y-4 px-4">
        <WindowSetting />
        <LogoutButton />
      </div>
    </>
  );
}
