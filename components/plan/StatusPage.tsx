import type { ReactNode } from "react";
import { Wind } from "lucide-react";
import { PHONE } from "@/lib/plan/copy";
import "./planner.css";

/** A calm full-screen message in the planner's look, for errors and missing pages. */
export function StatusPage({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <main className="ca-map fixed inset-0 flex items-center justify-center p-6">
      <section className="ca-surface w-full max-w-[420px] text-[var(--ink)]">
        <p className="ca-brand mb-4">
          <Wind size={24} strokeWidth={2.4} />
          {PHONE.brand}
        </p>
        <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-[var(--ink-2)]">{body}</p>
        <div className="mt-5 grid gap-2">{children}</div>
      </section>
    </main>
  );
}
