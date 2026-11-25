import { LogoutButton } from "../../../components/LogoutButton";
import { PageHeader } from "../../../components/PageHeader";

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" note="Settings and Excel import/export arrive in later phases." />
      <div className="px-4">
        <LogoutButton />
      </div>
    </>
  );
}
