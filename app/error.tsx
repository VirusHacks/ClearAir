"use client";

import Link from "next/link";
import { FAILURE } from "@/lib/plan/copy";
import { StatusPage } from "@/components/plan/StatusPage";

// No logging: an error can carry a trip URL, and coordinates never go to logs.
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <StatusPage title={FAILURE.title} body={FAILURE.body}>
      <button className="ca-primary" onClick={() => retry()}>
        {FAILURE.retry}
      </button>
      <Link className="ca-chip justify-center" href="/">
        {FAILURE.home}
      </Link>
    </StatusPage>
  );
}
