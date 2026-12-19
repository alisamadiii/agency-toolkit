import Link from "next/link";
import { Main } from "@/components/page/Main";
import { EmptyState } from "@/components/ui";

export default function AppNotFound() {
  return (
    <Main crumbs={[{ label: "SEO Team", href: "/" }, { label: "Not found" }]}>
      <EmptyState icon="scout" title="Nothing here" action={<Link href="/" className="btn btn-secondary">Go to the dashboard</Link>}>
        This client or page does not exist. It may have been removed.
      </EmptyState>
    </Main>
  );
}
