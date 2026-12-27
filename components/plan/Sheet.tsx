"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { usePlanCopy } from "@/components/plan/usePlanCopy";

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const { PHONE, lang } = usePlanCopy();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      lang={lang}
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="fixed inset-x-0 bottom-0 top-auto mx-auto max-h-[85dvh] w-full max-w-[480px] rounded-t-3xl bg-[var(--panel-solid)] text-[var(--ink)] backdrop:bg-black/35"
    >
      <div className="px-5 pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[var(--panel-solid)] py-2">
          <h2 id="sheet-title" className="text-xl font-semibold tracking-tight">
            {title}
          </h2>
          <button className="ca-icon" onClick={close} aria-label={PHONE.close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
