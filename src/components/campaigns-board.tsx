"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { CampaignDto } from "@/lib/client-types";
import { CampaignCard } from "@/components/campaign-card";
import { EmptyState, PageHeader, Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";

const filters = ["all", "active", "paused", "error", "completed", "canceled"];

export function CampaignsBoard() {
  const [campaigns, setCampaigns] = useState<CampaignDto[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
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
  return <>
    <PageHeader eyebrow="Live operations" title="Active Campaigns & Logs"
      description="Monitor provider-confirmed delivery, inspect every order, and control pending dispatches."
      action={<Link href="/launch" className="btn-primary"><Plus className="h-4 w-4" />New campaign</Link>} />
    <div className="mb-6 flex items-center justify-between gap-4">
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-white/[0.07] bg-slate-950/40 p-1">
        {filters.map((item) => <button key={item} onClick={() => setFilter(item)} className={cn("shrink-0 rounded-lg px-3 py-2 text-xs capitalize transition",
          filter === item ? "bg-white/[0.08] text-white" : "text-slate-500 hover:text-slate-300")}>{item}</button>)}
      </div>
      <button className="icon-button shrink-0" onClick={() => load()} title="Refresh campaigns"><RefreshCw className="h-4 w-4" /></button>
    </div>
    {error && <p className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-300">{error}</p>}
    {loading ? <div className="flex justify-center py-20"><Spinner className="h-6 w-6" /></div> : campaigns.length ?
      <div className="space-y-5">{campaigns.map((campaign) => <CampaignCard key={campaign.id} campaign={campaign} onUpdated={updated} />)}</div> :
      <EmptyState title={`No ${filter === "all" ? "" : filter} campaigns`} description="Launch a single campaign or coordinated bundle to populate the dispatch queue." />}
    <p className="mt-6 text-center text-[10px] text-slate-600">Campaign data refreshes every 15 seconds. Progress increases when the provider reports an order Completed.</p>
  </>;
}
