"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Layers3, Plus, Rocket, Trash2 } from "lucide-react";
import { apiFetch, splitCustomLines } from "@/lib/client";
import { PreviewDto } from "@/lib/client-types";
import { useServices } from "@/components/use-services";
import { ServiceOptions } from "@/components/service-options";
import { ScheduleChart } from "@/components/schedule-chart";
import { EmptyState, PageHeader, Spinner } from "@/components/ui";
import { formatNumber } from "@/lib/utils";

let nextRowId = 1;
type BundleRow = {
  key: number; name: string; serviceId: string; totalUnits: number; durationValue: number;
  durationUnit: string; curveType: string; jitterPercent: number; customText: string;
  preview?: PreviewDto;
};
function newRow(): BundleRow {
  return { key: nextRowId++, name: "", serviceId: "", totalUnits: 1000, durationValue: 12,
    durationUnit: "hours", curveType: "front_loaded", jitterPercent: 20, customText: "" };
}

export function BundleForm() {
  const router = useRouter();
  const { services, labels, loading } = useServices();
  const [targetUrl, setTargetUrl] = useState("");
  const [rows, setRows] = useState<BundleRow[]>([newRow()]);
  const [previewing, setPreviewing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const latestSignature = useRef("");
  latestSignature.current = JSON.stringify({ targetUrl, rows });
  const ready = rows.every((row) => row.preview);

  function update(key: number, patch: Partial<BundleRow>) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch, preview: undefined } : row));
    setError("");
  }
  function changeTarget(value: string) {
    setTargetUrl(value);
    setRows((current) => current.map((row) => ({ ...row, preview: undefined })));
  }
  async function previewAll() {
    setPreviewing(true); setError("");
    const signature = latestSignature.current;
    const keys = rows.map((row) => row.key);
    try {
      const data = await apiFetch<{ previews: PreviewDto[] }>("/api/bundles/preview", {
        method: "POST", body: JSON.stringify({ targetUrl, rows: rows.map((row) => {
          const service = services.find((item) => item.id === row.serviceId);
          return {
            name: row.name, serviceId: row.serviceId, totalUnits: row.totalUnits,
            durationValue: row.durationValue, durationUnit: row.durationUnit,
            curveType: row.curveType, jitterPercent: row.jitterPercent,
            customPayloadLines: service?.supportsCustomLines ? splitCustomLines(row.customText) : [],
          };
        }) }),
      });
      if (latestSignature.current !== signature) return;
      setRows((current) => current.map((row) => {
        const index = keys.indexOf(row.key);
        return index >= 0 ? { ...row, preview: data.previews[index] } : row;
      }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Bundle preview failed."); }
    finally { setPreviewing(false); }
  }
  async function startBundle() {
    if (!ready) return;
    setStarting(true); setError("");
    try {
      await apiFetch("/api/bundles", { method: "POST",
        body: JSON.stringify({ tokens: rows.map((row) => row.preview!.token) }) });
      router.push("/campaigns");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Bundle could not be started.");
      setStarting(false);
    }
  }
  if (loading) return <div className="flex justify-center py-24"><Spinner className="h-6 w-6" /></div>;
  if (!services.length) return <EmptyState title="No service aliases" description="Add a provider and service aliases before configuring a bundle." />;
  return <>
    <PageHeader eyebrow="Coordinated delivery" title="Multi-Metric Bundle Launcher"
      description="Point multiple service aliases at one target. Each metric receives its own independent curve and schedule."
      action={<button className="btn-secondary" onClick={() => setRows((current) => [...current, newRow()])}><Plus className="h-4 w-4" />Add service</button>} />
    <section className="panel mb-5 p-5 sm:p-6">
      <label className="label" htmlFor="bundle-target">Shared target URL</label>
      <input id="bundle-target" className="input" type="url" placeholder="https://example.com/post/123" value={targetUrl}
        onChange={(event) => changeTarget(event.target.value)} />
    </section>
    <div className="space-y-5">{rows.map((row, index) => {
      const service = services.find((item) => item.id === row.serviceId);
      const lineCount = splitCustomLines(row.customText).length;
      return <section key={row.key} className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-400/10 text-xs font-semibold text-indigo-300">{index + 1}</span>
            <h2 className="text-sm font-medium text-slate-200">Service configuration</h2></div>
          <button className="icon-button" disabled={rows.length === 1} title="Remove service"
            onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}><Trash2 className="h-4 w-4" /></button>
        </div>
        <div className="grid gap-6 p-5 sm:p-6 xl:grid-cols-[1fr_0.9fr]">
          <div className="space-y-4">
            <div><label className="label">Service Alias</label><select className="input" value={row.serviceId}
              onChange={(event) => update(row.key, { serviceId: event.target.value })}><ServiceOptions services={services} labels={labels} /></select></div>
            <div><label className="label">Campaign name <span className="text-slate-600">(optional)</span></label>
              <input className="input" value={row.name} onChange={(event) => update(row.key, { name: event.target.value })} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Total units</label><input className="input" type="number" min={1} value={row.totalUnits}
                onChange={(event) => update(row.key, { totalUnits: Number(event.target.value) })} /></div>
              <div><label className="label">Timeframe</label><div className="flex gap-2">
                <input aria-label={`Row ${index + 1} duration`} className="input min-w-0" type="number" min={1} value={row.durationValue}
                  onChange={(event) => update(row.key, { durationValue: Number(event.target.value) })} />
                <select aria-label={`Row ${index + 1} duration unit`} className="input w-[105px]" value={row.durationUnit}
                  onChange={(event) => update(row.key, { durationUnit: event.target.value })}><option value="minutes">Minutes</option>
                  <option value="hours">Hours</option><option value="days">Days</option></select></div></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Distribution curve</label><select className="input" value={row.curveType}
                onChange={(event) => update(row.key, { curveType: event.target.value })}>
                <option value="front_loaded">Front-Loaded 60/25/15</option><option value="linear">Linear</option></select></div>
              <div><label className="label">Jitter: ±{row.jitterPercent}%</label><input type="range" min={0} max={100} step={5}
                value={row.jitterPercent} onChange={(event) => update(row.key, { jitterPercent: Number(event.target.value) })} className="mt-3 w-full accent-emerald-400" /></div>
            </div>
            {service?.supportsCustomLines && <div><div className="flex justify-between"><label className="label">Custom text lines</label>
              <span className={`text-xs ${lineCount === row.totalUnits ? "text-emerald-300" : "text-amber-300"}`}>{lineCount} / {row.totalUnits}</span></div>
              <textarea className="input min-h-28 font-mono text-xs" value={row.customText} placeholder="One custom line per unit"
                onChange={(event) => update(row.key, { customText: event.target.value })} /></div>}
          </div>
          <div className="flex min-h-56 flex-col justify-center rounded-xl border border-white/[0.07] bg-slate-950/35 p-4">
            {row.preview ? <><div className="mb-2 flex items-center justify-between text-xs"><span className="text-slate-400">{row.preview.summary.batchCount} scheduled batches</span>
              <span className="font-medium text-emerald-300">{formatNumber(row.preview.summary.totalUnits)} units</span></div>
              <ScheduleChart batches={row.preview.batches} compact /></> : <div className="text-center">
              <Layers3 className="mx-auto mb-3 h-7 w-7 text-slate-700" /><p className="text-xs text-slate-500">Preview this service with the button below.</p></div>}
          </div>
        </div>
      </section>;
    })}</div>
    <div className="sticky bottom-4 z-20 mt-6 rounded-2xl border border-white/10 bg-slate-900/95 p-4 shadow-2xl backdrop-blur-xl">
      {error && <p className="mb-3 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-300">{error}</p>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-slate-500">{rows.length} campaign{rows.length === 1 ? "" : "s"} · Preview all rows before launching. Any edit invalidates that row&apos;s preview.</p>
        <div className="flex gap-3"><button className="btn-secondary" onClick={previewAll} disabled={previewing || starting || !targetUrl}>
          {previewing ? <Spinner /> : <Layers3 className="h-4 w-4" />}Preview schedules</button>
          <button className="btn-primary" onClick={startBundle} disabled={!ready || starting || previewing}>
            {starting ? <Spinner /> : <Rocket className="h-4 w-4" />}Launch bundle</button></div>
      </div>
    </div>
  </>;
}
