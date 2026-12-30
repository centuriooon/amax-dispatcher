"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, X, Zap } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { CampaignDto, WorkerTickResult } from "@/lib/client-types";
import { CampaignCard } from "@/components/campaign-card";
import { EmptyState, PageHeader, Spinner } from "@/components/ui";
import { cn, formatDateTime, getErrorMessage } from "@/lib/utils";

const filters = ["all", "active", "paused", "error", "completed", "canceled"];

export function CampaignsBoard() {
  const [campaigns, setCampaigns] = useState<CampaignDto[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ticking, setTicking] = useState(false);
  const [tick, setTick] = useState<WorkerTickResult | null>(null);
  const [tickError, setTickError] = useState("");
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await apiFetch<{ campaigns: CampaignDto[] }>(`/api/campaigns${filter === "all" ? "" : `?status=${filter}`}`);
      setCampaigns(data.campaigns); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load campaigns."); }
    finally { setLoading(false); }
  }, [filter]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(true), 15_000);
    return () => clearInterval(timer);
  }, [load]);
  function updated(campaign: CampaignDto) {
    setCampaigns((current) => current.map((item) => item.id === campaign.id ? { ...item, ...campaign } : item));
  }
  async function runDispatcher() {
    setTicking(true); setTickError("");
    try {
      const data = await apiFetch<{ result: WorkerTickResult }>("/api/dispatcher/tick", { method: "POST" });
      setTick(data.result);
      await load(true);
    } catch (reason) {
      setTick(null);
      setTickError(getErrorMessage(reason));
    } finally { setTicking(false); }
  }
  return <>
    <PageHeader eyebrow="Live operations" title="Active Campaigns & Logs"
      description="Monitor provider-confirmed delivery, inspect every order, and control pending dispatches."
      action={<div className="flex flex-wrap items-center gap-2">
        <button className="btn-secondary" disabled={ticking} onClick={() => void runDispatcher()} title="Force an immediate dispatcher tick">
          {ticking ? <Spinner /> : <Zap className="h-4 w-4" />}Run Dispatcher Now</button>
        <Link href="/launch" className="btn-primary"><Plus className="h-4 w-4" />New campaign</Link>
      </div>} />
    <div className="mb-6 flex items-center justify-between gap-4">
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-white/[0.07] bg-slate-950/40 p-1">
        {filters.map((item) => <button key={item} onClick={() => setFilter(item)} className={cn("shrink-0 rounded-lg px-3 py-2 text-xs capitalize transition",
          filter === item ? "bg-white/[0.08] text-white" : "text-slate-500 hover:text-slate-300")}>{item}</button>)}
      </div>
      <button className="icon-button shrink-0" onClick={() => load()} title="Refresh campaigns"><RefreshCw className="h-4 w-4" /></button>
    </div>
    {(tick || tickError) && <div className={cn("mb-5 flex items-start justify-between gap-4 rounded-xl border p-4",
      tickError || tick?.errors.length ? "border-rose-400/20 bg-rose-400/10" : "border-emerald-400/20 bg-emerald-400/10")}>
      <div className="min-w-0 space-y-1.5 text-xs leading-5">
        {tickError ? <p className="text-rose-300">Manual dispatcher tick failed: {tickError}</p> : tick && <>
          <p className="text-slate-200">Manual tick at {formatDateTime(tick.startedAt)} · {tick.ran
            ? `polled ${tick.polled} order${tick.polled === 1 ? "" : "s"}, dispatched ${tick.dispatched} batch${tick.dispatched === 1 ? "" : "es"} in ${tick.durationMs} ms`
            : "skipped — a dispatcher tick is already running. Try again in a moment."}</p>
          {tick.errors.length > 0 && <ul className="space-y-1 text-rose-300">{tick.errors.map((message, index) =>
            <li key={index} className="break-words font-mono text-[11px]">• {message}</li>)}</ul>}
        </>}
      </div>
      <button className="icon-button !h-7 !w-7 shrink-0" onClick={() => { setTick(null); setTickError(""); }} title="Dismiss tick result">
        <X className="h-3.5 w-3.5" /></button>
    </div>}
    {error && <p className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-300">{error}</p>}
    {loading ? <div className="flex justify-center py-20"><Spinner className="h-6 w-6" /></div> : campaigns.length ?
      <div className="space-y-5">{campaigns.map((campaign) => <CampaignCard key={campaign.id} campaign={campaign} onUpdated={updated} />)}</div> :
      <EmptyState title={`No ${filter === "all" ? "" : filter} campaigns`} description="Launch a single campaign or coordinated bundle to populate the dispatch queue." />}
    <p className="mt-6 text-center text-[10px] text-slate-600">Campaign data refreshes every 15 seconds. Progress increases when the provider reports an order Completed.</p>
  </>;
}
