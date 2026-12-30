"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { CampaignDto } from "@/lib/client-types";
import { CURVE_LABELS } from "@/lib/constants";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { CampaignActions } from "@/components/campaign-actions";
import { BatchTable } from "@/components/batch-table";
import { ScheduleChart } from "@/components/schedule-chart";
import { PageHeader, ProgressBar, Spinner, StatusBadge } from "@/components/ui";

export function CampaignDetail({ id }: { id: string }) {
  const [campaign, setCampaign] = useState<CampaignDto | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ campaign: CampaignDto }>(`/api/campaigns/${id}`);
      setCampaign(data.campaign); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Campaign not found."); }
  }, [id]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20_000);
    return () => clearInterval(timer);
  }, [load]);
  if (!campaign) return <div className="flex justify-center py-24">{error ? <p className="text-sm text-rose-300">{error}</p> : <Spinner className="h-6 w-6" />}</div>;
  const percent = Math.round(campaign.completedUnits / campaign.totalUnits * 100);
  return <>
    <Link href="/campaigns" className="mb-5 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" />Back to campaigns</Link>
    <PageHeader eyebrow="Campaign detail" title={campaign.name} description={campaign.service.friendlyName}
      action={<CampaignActions campaign={campaign} onUpdated={(updated) =>
      setCampaign((current) => current ? { ...current, ...updated, batches: current.batches } : updated)} />} />
    {error && <p className="mb-5 text-xs text-rose-300">{error}</p>}
    <section className="panel mb-6 p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div><StatusBadge status={campaign.status} /><a href={campaign.targetUrl} target="_blank" rel="noreferrer"
          className="mt-3 flex items-center gap-2 break-all text-sm text-slate-300 hover:text-emerald-300">{campaign.targetUrl}<ExternalLink className="h-3.5 w-3.5 shrink-0" /></a></div>
        <div className="grid grid-cols-3 gap-7 text-right"><div><div className="text-xs text-slate-600">Total units</div><div className="mt-1 text-lg font-semibold text-white">{formatNumber(campaign.totalUnits)}</div></div>
          <div><div className="text-xs text-slate-600">Batches</div><div className="mt-1 text-lg font-semibold text-white">{campaign.batches?.length ?? "—"}</div></div>
          <div><div className="text-xs text-slate-600">Progress</div><div className="mt-1 text-lg font-semibold text-emerald-300">{percent}%</div></div></div>
      </div><div className="mt-6"><ProgressBar value={campaign.completedUnits} max={campaign.totalUnits} /></div>
      <div className="mt-5 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
        <div><span className="text-slate-600">Provider</span><p className="mt-1 text-slate-300">{campaign.service.providerName}</p></div>
        <div><span className="text-slate-600">Duration</span><p className="mt-1 text-slate-300">{campaign.durationValue} {campaign.durationUnit}</p></div>
        <div><span className="text-slate-600">Curve</span><p className="mt-1 text-slate-300">{CURVE_LABELS[campaign.curveType]} · ±{campaign.jitterPercent}%</p></div>
        <div><span className="text-slate-600">Created</span><p className="mt-1 text-slate-300">{formatDateTime(campaign.createdAt)}</p></div>
      </div>
    </section>
    <section className="panel mb-6 p-5 sm:p-6"><h2 className="mb-1 text-sm font-medium text-white">Delivery curve</h2>
      <p className="mb-4 text-xs text-slate-500">Exact planned batches and cumulative units across the campaign timeline.</p>
      <ScheduleChart batches={campaign.batches ?? []} /></section>
    <BatchTable campaignId={campaign.id} supportsRefill={campaign.service.supportsRefill} />
  </>;
}
