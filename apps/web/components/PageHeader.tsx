import { AppHeader } from "./AppHeader";

export function PageHeader({ title, note }: { title: string; note: string }) {
  return <AppHeader title={title} subtitle={note} />;
}
