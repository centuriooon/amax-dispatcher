"use client";

import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, description, action }: {
  eyebrow?: string; title: string; description: string; action?: React.ReactNode;
}) {
  return <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
    <div>
      {eyebrow && <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-400">{eyebrow}</p>}
      <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{description}</p>
    </div>
    {action}
  </div>;
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn("h-4 w-4 animate-spin", className)} aria-label="Loading" />;
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
    completed: "border-sky-400/20 bg-sky-400/10 text-sky-300",
    pending: "border-slate-400/20 bg-slate-400/10 text-slate-300",
    submitted: "border-violet-400/20 bg-violet-400/10 text-violet-300",
    in_progress: "border-amber-400/20 bg-amber-400/10 text-amber-300",
    paused: "border-amber-400/20 bg-amber-400/10 text-amber-300",
    failed: "border-rose-400/20 bg-rose-400/10 text-rose-300",
    error: "border-rose-400/20 bg-rose-400/10 text-rose-300",
    canceled: "border-slate-400/20 bg-slate-400/10 text-slate-400",
  };
  return <span className={cn("inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider", styles[status] ?? styles.pending)}>
    {status.replace("_", " ")}
  </span>;
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const percent = max ? Math.min(100, (value / max) * 100) : 0;
  return <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
    <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all" style={{ width: `${percent}%` }} />
  </div>;
}

export function Toast({ message, kind = "success", onClose }: {
  message: string; kind?: "success" | "error"; onClose: () => void;
}) {
  return <div role="alert" className={cn("fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-3 rounded-xl border bg-slate-900 p-4 text-sm shadow-2xl",
    kind === "error" ? "border-rose-400/30 text-rose-200" : "border-emerald-400/30 text-emerald-100")}>
    {kind === "error" ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
    <span className="leading-5">{message}</span>
    <button onClick={onClose} aria-label="Dismiss"><X className="h-4 w-4 opacity-60" /></button>
  </div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="panel flex flex-col items-center px-6 py-16 text-center">
    <div className="mb-4 h-10 w-10 rounded-xl border border-white/10 bg-white/[0.03]" />
    <h3 className="font-medium text-slate-200">{title}</h3>
    <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">{description}</p>
  </div>;
}
