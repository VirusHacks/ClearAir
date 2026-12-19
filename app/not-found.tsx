import Link from "next/link";
import { FAILURE } from "@/lib/plan/copy";
import { StatusPage } from "@/components/plan/StatusPage";

export default function NotFound() {
  return (
    <StatusPage title={FAILURE.missing} body={FAILURE.missingBody}>
      <Link className="ca-primary" href="/">
        {FAILURE.home}
      </Link>
    </StatusPage>
  );
}
