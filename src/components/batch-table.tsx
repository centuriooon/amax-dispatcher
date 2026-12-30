"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { BatchDto } from "@/lib/client-types";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { Spinner, StatusBadge } from "@/components/ui";

export function BatchTable({ campaignId }: { campaignId: string }) {
  const [batches, setBatches] = useState<BatchDto[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const pageSize = 25;
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ batches: BatchDto[]; total: number }>(`/api/campaigns/${campaignId}/batches?page=${page}&pageSize=${pageSize}`);
      setBatches(data.batches); setTotal(data.total); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load batches."); }
    finally { setLoading(false); }
  }, [campaignId, page]);
  useEffect(() => { void load(); }, [load]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-slate-950/35">
    <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
      <h3 className="text-xs font-medium text-slate-300">Batch dispatch log <span className="ml-2 text-slate-600">{total} total</span></h3>
      <button className="text-[11px] text-emerald-300" onClick={load}>Refresh</button>
    </div>
    {error && <p className="p-4 text-xs text-rose-300">{error}</p>}
    <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left">
      <thead className="bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-500"><tr>
        <th className="table-cell">#</th><th className="table-cell">Scheduled for</th><th className="table-cell">Actual sent</th>
        <th className="table-cell">Units</th><th className="table-cell">External order</th><th className="table-cell">Status</th><th className="table-cell">Response</th>
      </tr></thead>
      <tbody className="divide-y divide-white/[0.05]">{batches.map((batch) => <tr key={batch.id} className="hover:bg-white/[0.015]">
        <td className="table-cell text-slate-600">{batch.sequenceNumber}</td>
        <td className="table-cell whitespace-nowrap text-slate-300">{formatDateTime(batch.scheduledFor)}</td>
        <td className="table-cell whitespace-nowrap text-slate-400">{formatDateTime(batch.actualSentAt)}</td>
        <td className="table-cell text-emerald-300">{formatNumber(batch.plannedUnits)}
          {!!batch.customPayloadLines?.length && <details className="mt-1"><summary className="cursor-pointer text-[10px] text-slate-500">{batch.customPayloadLines.length} lines</summary>
            <pre className="mt-2 max-w-56 whitespace-pre-wrap text-[10px] text-slate-500">{batch.customPayloadLines.join("\n")}</pre></details>}</td>
        <td className="table-cell font-mono text-slate-400">{batch.externalOrderId || "—"}</td>
        <td className="table-cell"><StatusBadge status={batch.status} />{batch.lastError && <p className="mt-2 max-w-48 text-[10px] leading-4 text-rose-300">{batch.lastError}</p>}</td>
        <td className="table-cell">{batch.rawResponse ? <details><summary className="cursor-pointer text-slate-500">View JSON</summary>
          <pre className="mt-2 max-w-72 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 p-2 text-[10px] text-slate-400">{JSON.stringify(batch.rawResponse, null, 2)}</pre></details> : "—"}</td>
      </tr>)}</tbody>
    </table></div>
    {loading && <div className="flex justify-center border-t border-white/[0.07] py-4"><Spinner /></div>}
    <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-3 text-xs text-slate-500">
      <span>Page {page} of {pages}</span><div className="flex gap-2">
        <button className="icon-button !h-7 !w-7" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft className="h-3.5 w-3.5" /></button>
        <button className="icon-button !h-7 !w-7" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}><ChevronRight className="h-3.5 w-3.5" /></button>
      </div></div>
  </div>;
}
