"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock3, Info, RefreshCw, Rocket } from "lucide-react";
import { apiFetch, splitCustomLines } from "@/lib/client";
import { CampaignDto, PreviewDto } from "@/lib/client-types";
import { useServices } from "@/components/use-services";
import { ServiceOptions } from "@/components/service-options";
import { PreviewPanel } from "@/components/preview-panel";
import { EmptyState, PageHeader, Spinner } from "@/components/ui";

const initialForm = {
  name: "", targetUrl: "", serviceId: "", totalUnits: 1000,
  durationValue: 12, durationUnit: "hours", curveType: "front_loaded",
  jitterPercent: 20, customText: "",
};
type FormState = typeof initialForm;

export function LaunchForm() {
  const router = useRouter();
  const { services, labels, loading, error } = useServices();
  const [form, setForm] = useState<FormState>(initialForm);
  const [preview, setPreview] = useState<PreviewDto | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const [revision, setRevision] = useState(0);
  const selectedService = useMemo(() => services.find((service) => service.id === form.serviceId), [services, form.serviceId]);
  const customLines = splitCustomLines(form.customText);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setStartError("");
  }

  useEffect(() => {
    const lines = splitCustomLines(form.customText);
    setPreview(null); setPreviewError("");
    if (!selectedService || !form.targetUrl || form.totalUnits < 1 || form.durationValue < 1) return;
    try { new URL(form.targetUrl); } catch { return; }
    if (selectedService.supportsCustomLines && lines.length !== form.totalUnits) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPreviewing(true);
      try {
        const data = await apiFetch<{ preview: PreviewDto }>("/api/campaigns/preview", {
          method: "POST", signal: controller.signal,
          body: JSON.stringify({
            name: form.name, targetUrl: form.targetUrl, serviceId: form.serviceId,
            totalUnits: form.totalUnits, durationValue: form.durationValue,
            durationUnit: form.durationUnit, curveType: form.curveType,
            jitterPercent: form.jitterPercent, customPayloadLines: selectedService.supportsCustomLines ? lines : [],
          }),
        });
        setPreview(data.preview);
      } catch (reason) {
        if (!controller.signal.aborted) setPreviewError(reason instanceof Error ? reason.message : "Preview failed.");
      } finally { if (!controller.signal.aborted) setPreviewing(false); }
    }, 700);
    return () => { clearTimeout(timer); controller.abort(); setPreviewing(false); };
  }, [form, selectedService, revision]);

  async function start() {
    if (!preview) return;
    setStarting(true); setStartError("");
    try {
      const data = await apiFetch<{ campaign: CampaignDto }>("/api/campaigns", {
        method: "POST", body: JSON.stringify({ token: preview.token }),
      });
      router.push(`/campaigns/${data.campaign.id}`);
    } catch (reason) {
      setStartError(reason instanceof Error ? reason.message : "Campaign could not be started.");
      setStarting(false);
    }
  }

  if (loading) return <div className="flex justify-center py-24"><Spinner className="h-6 w-6" /></div>;
  if (!services.length) return <>
    <PageHeader title="Launch Campaign" description="Create an organic, precisely scheduled API delivery campaign." />
    <EmptyState title="Configure a service first" description={error || "Add a provider and at least one service alias before launching a campaign."} />
    <Link href="/services" className="btn-primary mx-auto mt-5 w-fit">Open service manager<ArrowRight className="h-4 w-4" /></Link>
  </>;
  return <>
    <PageHeader eyebrow="Campaign operations" title="Launch Campaign"
      description="Build a delivery schedule, inspect every batch, then hand it to the persistent 24/7 dispatcher."
      action={<div className="flex items-center gap-2 text-xs text-slate-500"><span className="h-2 w-2 rounded-full bg-emerald-400" />Worker checks every 30 seconds</div>} />
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(360px,0.78fr)_minmax(500px,1.22fr)]">
      <section className="panel p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between"><h2 className="font-medium text-white">Campaign configuration</h2>
          <span className="text-[10px] uppercase tracking-widest text-slate-600">Step 01</span></div>
        <div className="space-y-5">
          <div><label className="label" htmlFor="service">Service Alias</label>
            <select id="service" className="input" value={form.serviceId} onChange={(event) => update("serviceId", event.target.value)}>
              <ServiceOptions services={services} labels={labels} />
            </select>
            {selectedService && <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500"><Info className="h-3 w-3" />
              {selectedService.minUnits.toLocaleString()}–{selectedService.maxUnits.toLocaleString()} units per batch</p>}</div>
          <div><label className="label" htmlFor="target">Target URL</label>
            <input id="target" className="input" type="url" placeholder="https://example.com/post/123" value={form.targetUrl}
              onChange={(event) => update("targetUrl", event.target.value)} /></div>
          <div><label className="label" htmlFor="name">Campaign name <span className="text-slate-600">(optional)</span></label>
            <input id="name" className="input" placeholder="Auto-generated from the service" maxLength={120} value={form.name}
              onChange={(event) => update("name", event.target.value)} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label" htmlFor="units">Total units</label>
              <input id="units" className="input" type="number" min={1} value={form.totalUnits}
                onChange={(event) => update("totalUnits", Number(event.target.value))} /></div>
            <div><label className="label">Delivery timeframe</label>
              <div className="flex gap-2"><input aria-label="Duration value" className="input min-w-0" type="number" min={1} value={form.durationValue}
                onChange={(event) => update("durationValue", Number(event.target.value))} />
                <select aria-label="Duration unit" className="input w-[112px]" value={form.durationUnit}
                  onChange={(event) => update("durationUnit", event.target.value)}><option value="minutes">Minutes</option>
                  <option value="hours">Hours</option><option value="days">Days</option></select></div></div>
          </div>
          <div><span className="label">Distribution curve</span>
            <div className="grid grid-cols-2 rounded-xl border border-white/10 bg-slate-950/60 p-1">
              {[["linear", "Linear"], ["front_loaded", "Front-Loaded"]].map(([value, label]) =>
                <button type="button" key={value} onClick={() => update("curveType", value)} className={`rounded-lg px-3 py-2 text-xs transition ${form.curveType === value ? "bg-white/10 text-white shadow" : "text-slate-500"}`}>
                  {label}{value === "front_loaded" && <span className="ml-1 text-[9px] text-indigo-300">60/25/15</span>}</button>)}
            </div></div>
          <div><div className="flex justify-between"><label className="label" htmlFor="jitter">Organic randomization</label>
            <span className="text-xs text-emerald-300">±{form.jitterPercent}%</span></div>
            <input id="jitter" type="range" min={0} max={100} step={5} value={form.jitterPercent}
              onChange={(event) => update("jitterPercent", Number(event.target.value))} className="w-full accent-emerald-400" /></div>
          {selectedService?.supportsCustomLines && <div>
            <div className="flex items-center justify-between"><label className="label" htmlFor="lines">Custom text lines</label>
              <span className={`text-xs ${customLines.length === form.totalUnits ? "text-emerald-300" : "text-amber-300"}`}>{customLines.length} / {form.totalUnits}</span></div>
            <textarea id="lines" className="input min-h-36 resize-y font-mono text-xs" placeholder={"First custom line\nSecond custom line\nThird custom line"}
              value={form.customText} onChange={(event) => update("customText", event.target.value)} />
            <p className="mt-2 text-[11px] text-slate-500">One non-empty line per unit. Lines are allocated in order and sent as comments.</p>
          </div>}
        </div>
      </section>
      <section className="panel min-h-[500px] p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between"><div><h2 className="font-medium text-white">Live schedule</h2>
          <p className="mt-1 text-xs text-slate-500">Bars show batch units; the line shows cumulative delivery.</p></div>
          <button className="icon-button" onClick={() => setRevision((value) => value + 1)} title="Refresh preview"><RefreshCw className="h-4 w-4" /></button></div>
        {previewing && <div className="mb-4 flex items-center gap-2 text-xs text-emerald-300"><Spinner />Calculating exact schedule…</div>}
        {previewError && <p className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs leading-5 text-rose-300">{previewError}</p>}
        {preview ? <><PreviewPanel preview={preview} />
          {startError && <p className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-300">{startError}</p>}
          <button onClick={start} disabled={starting || previewing} className="btn-primary mt-6 w-full py-3">
            {starting ? <Spinner /> : <Rocket className="h-4 w-4" />}Start campaign<ArrowRight className="h-4 w-4" /></button>
          <p className="mt-3 text-center text-[10px] text-slate-600">The signed preview expires after 30 minutes. The exact batches above will be created.</p>
        </> : !previewing && <div className="flex min-h-80 flex-col items-center justify-center text-center">
          <Clock3 className="mb-4 h-8 w-8 text-slate-700" /><p className="text-sm text-slate-400">Your schedule will appear here</p>
          <p className="mt-2 max-w-xs text-xs leading-5 text-slate-600">Choose a service and enter a valid target, units, and timeframe. Custom-line counts must match exactly.</p>
        </div>}
      </section>
    </div>
  </>;
}
