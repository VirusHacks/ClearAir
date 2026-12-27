"use client";

import { planCopy } from "@/lib/plan/copy";
import { useWinter } from "@/store/winter";

const COPY = { en: planCopy("en"), hi: planCopy("hi") };

export type PlanCopy = (typeof COPY)["en"];

/** The trip screens' wording in the language the person chose. */
export const usePlanCopy = () => COPY[useWinter((s) => s.lang)];
