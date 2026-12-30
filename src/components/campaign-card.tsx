"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { CampaignDto } from "@/lib/client-types";
import { CURVE_LABELS } from "@/lib/constants";
import { formatDate, formatNumber, safeTargetLabel } from "@/lib/utils";
import { CampaignActions } from "@/components/campaign-actions";
import { BatchTable } from "@/components/batch-table";
import { CurveGlyph } from "@/components/schedule-chart";
import { ProgressBar, StatusBadge } from "@/components/ui";

export function CampaignCard({ campaign, onUpdated }: {
  campaign: CampaignDto; onUpdated: (campaign: CampaignDto) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const percent = campaign.totalUnits ? Math.round(campaign.completedUnits / campaign.totalUnits * 100) : 0;
  return <article className="panel overflow-hidden">
    <div className="p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0"><div className="mb-2 flex flex-wrap items-center gap-2"><StatusBadge status={campaign.status} />
          <span className="text-[10px] uppercase tracking-wider text-slate-600">{campaign.service.category.replace("_", " ")}</span></div>
          <Link href={`/campaigns/${campaign.id}`} className="block truncate text-base font-medium text-white hover:text-emerald-300">{campaign.name}</Link>
          <a href={campaign.targetUrl} target="_blank" rel="noreferrer" className="mt-1.5 flex max-w-full items-center gap-1.5 truncate text-xs text-slate-500 hover:text-slate-300">
            <span className="truncate">{safeTargetLabel(campaign.targetUrl)}</span><ExternalLink className="h-3 w-3 shrink-0" /></a></div>
        <CampaignActions campaign={campaign} onUpdated={onUpdated} />
      </div>
      <div className="mt-6 grid gap-5 md:grid-cols-[1fr_auto] md:items-end">
        <div><div className="mb-2 flex items-end justify-between"><div>
          <span className="text-xl font-semibold text-white">{formatNumber(campaign.completedUnits)}</span>
          <span className="ml-1 text-xs text-slate-500">/ {formatNumber(campaign.totalUnits)} units</span></div>
          <span className="text-xs font-medium text-emerald-300">{percent}%</span></div><ProgressBar value={campaign.completedUnits} max={campaign.totalUnits} /></div>
        <CurveGlyph curve={campaign.curveType} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-4 text-xs sm:grid-cols-4">
        <div><div className="text-slate-600">Service</div><div className="mt-1 truncate text-slate-300">{campaign.service.friendlyName}</div></div>
        <div><div className="text-slate-600">Provider</div><div className="mt-1 text-slate-300">{campaign.service.providerName}</div></div>
        <div><div className="text-slate-600">Schedule</div><div className="mt-1 text-slate-300">{campaign.durationValue} {campaign.durationUnit}</div></div>
        <div><div className="text-slate-600">Curve</div><div className="mt-1 text-slate-300">{CURVE_LABELS[campaign.curveType]}</div></div>
      </div>
      {campaign.status === "error" && <p className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-300">Dispatch paused after a provider error. Expand the batch log for details.</p>}
      <div className="mt-5 flex items-center justify-between">
        <span className="text-[10px] text-slate-600">Created {formatDate(campaign.createdAt)}</span>
        <button className="flex items-center gap-2 text-xs text-slate-400 hover:text-white" onClick={() => setExpanded(!expanded)}>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}{expanded ? "Hide" : "View"} batches</button>
      </div>
    </div>
    {expanded && <div className="border-t border-white/[0.07] p-4 sm:p-5"><BatchTable campaignId={campaign.id} supportsRefill={campaign.service.supportsRefill} /></div>}
  </article>;
}
