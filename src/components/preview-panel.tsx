"use client";

import { CalendarClock, Layers3 } from "lucide-react";
import { PreviewDto } from "@/lib/client-types";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { ScheduleChart } from "@/components/schedule-chart";

export function PreviewPanel({ preview }: { preview: PreviewDto }) {
  const { summary } = preview;
  return <div className="space-y-5">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[
        ["Batches", formatNumber(summary.batchCount)],
        ["Total units", formatNumber(summary.totalUnits)],
        ["Smallest", formatNumber(summary.minBatchUnits)],
        ["Largest", formatNumber(summary.maxBatchUnits)],
      ].map(([label, value]) => <div key={label} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
        <div className="mt-1.5 text-lg font-semibold text-white">{value}</div>
      </div>)}
    </div>
    <ScheduleChart batches={preview.batches} />
    <div className="flex flex-col gap-2 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
      <span className="flex items-center gap-2"><CalendarClock className="h-3.5 w-3.5 text-emerald-400" />{formatDateTime(summary.startsAt)}</span>
      <span>until {formatDateTime(summary.endsAt)}</span>
    </div>
    <details className="rounded-xl border border-white/[0.07] bg-slate-950/35">
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-xs font-medium text-slate-300">
        <Layers3 className="h-3.5 w-3.5" />Inspect scheduled batches
      </summary>
      <div className="max-h-72 overflow-auto border-t border-white/[0.07]">
        <table className="w-full text-left"><thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-500">
          <tr><th className="table-cell">#</th><th className="table-cell">Scheduled for</th><th className="table-cell">Units</th><th className="table-cell">Lines</th></tr>
        </thead><tbody className="divide-y divide-white/[0.05]">{preview.batches.map((batch) =>
          <tr key={batch.sequenceNumber}><td className="table-cell text-slate-500">{batch.sequenceNumber}</td>
            <td className="table-cell text-slate-300">{formatDateTime(batch.scheduledFor)}</td>
            <td className="table-cell text-emerald-300">{formatNumber(batch.plannedUnits)}</td>
            <td className="table-cell text-slate-500">{batch.customPayloadLines?.length || "—"}</td></tr>)}
        </tbody></table>
      </div>
    </details>
  </div>;
}
