"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { CategoryLabels, ProviderDto, ServiceDto } from "@/lib/client-types";
import { CATEGORIES } from "@/lib/constants";
import { formatNumber } from "@/lib/utils";
import { EmptyState, Spinner, Toast } from "@/components/ui";

const blank = { providerId: "", category: "Type_1", friendlyName: "", externalServiceId: 1,
  minUnits: 100, maxUnits: 10000, supportsCustomLines: false, supportsRefill: false, maxConcurrentOrders: 1 };

export function ServiceManager({ services, providers, labels, reload }: {
  services: ServiceDto[]; providers: ProviderDto[]; labels: CategoryLabels; reload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  function edit(service?: ServiceDto) {
    setEditing(service?.id ?? "new");
    setForm(service ? {
      providerId: service.providerId, category: service.category, friendlyName: service.friendlyName,
      externalServiceId: service.externalServiceId, minUnits: service.minUnits, maxUnits: service.maxUnits,
      supportsCustomLines: service.supportsCustomLines, supportsRefill: service.supportsRefill,
      maxConcurrentOrders: service.maxConcurrentOrders,
    } : { ...blank, providerId: providers[0]?.id ?? "" });
  }
  async function save() {
    setBusy("save"); setError("");
    try {
      await apiFetch(editing === "new" ? "/api/services" : `/api/services/${editing}`, {
        method: editing === "new" ? "POST" : "PATCH", body: JSON.stringify(form),
      });
      setEditing(null); await reload(); setMessage("Service alias saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Service could not be saved."); }
    finally { setBusy(""); }
  }
  async function remove(service: ServiceDto) {
    if (!window.confirm(`Delete alias ${service.friendlyName}?`)) return;
    setBusy(service.id);
    try { await apiFetch(`/api/services/${service.id}`, { method: "DELETE" }); await reload(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Service could not be deleted."); }
    finally { setBusy(""); }
  }
  if (!providers.length) return <EmptyState title="Add a provider first" description="A service alias must belong to a configured provider." />;
  return <div className="space-y-5">
    <div className="flex justify-end"><button className="btn-primary" onClick={() => edit()}><Plus className="h-4 w-4" />Add service alias</button></div>
    {editing && <section className="panel border-emerald-400/20 p-5 sm:p-6">
      <h2 className="mb-5 text-sm font-medium text-white">{editing === "new" ? "Create service alias" : "Edit service alias"}</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div><label className="label">Friendly name</label><input className="input" placeholder="High-Retention Tier 1" value={form.friendlyName}
          onChange={(event) => setForm({ ...form, friendlyName: event.target.value })} /></div>
        <div><label className="label">Provider</label><select className="input" value={form.providerId}
          onChange={(event) => setForm({ ...form, providerId: event.target.value })}>{providers.map((provider) =>
            <option key={provider.id} value={provider.id}>{provider.name}</option>)}</select></div>
        <div><label className="label">Category</label><select className="input" value={form.category}
          onChange={(event) => setForm({ ...form, category: event.target.value })}>{CATEGORIES.map((category) =>
            <option key={category} value={category}>{labels[category] ?? category}</option>)}</select></div>
        <div><label className="label">External service ID</label><input className="input" type="number" min={1} value={form.externalServiceId}
          onChange={(event) => setForm({ ...form, externalServiceId: Number(event.target.value) })} /></div>
        <div><label className="label">Minimum units / batch</label><input className="input" type="number" min={1} value={form.minUnits}
          onChange={(event) => setForm({ ...form, minUnits: Number(event.target.value) })} /></div>
        <div><label className="label">Maximum units / batch</label><input className="input" type="number" min={1} value={form.maxUnits}
          onChange={(event) => setForm({ ...form, maxUnits: Number(event.target.value) })} /></div>
        <div><label className="label">Max concurrent orders</label><input className="input" type="number" min={1} max={100} value={form.maxConcurrentOrders}
          onChange={(event) => setForm({ ...form, maxConcurrentOrders: Number(event.target.value) })} />
          <p className="mt-1.5 text-[11px] leading-4 text-slate-500">1 waits for each order to complete before sending the next.
            Raise it for services with a long start time (e.g. 0–6h) so batches can still be submitted on schedule.</p></div>
      </div>
      <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] bg-slate-950/35 p-4">
        <input type="checkbox" className="mt-0.5 accent-emerald-400" checked={form.supportsCustomLines}
          onChange={(event) => setForm({ ...form, supportsCustomLines: event.target.checked })} />
        <span><span className="block text-xs font-medium text-slate-300">Supports custom text lines</span>
          <span className="mt-1 block text-[11px] leading-4 text-slate-500">Each unit represents one line. The dispatcher sends allocated lines as newline-separated comments.</span></span>
      </label>
      <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] bg-slate-950/35 p-4">
        <input type="checkbox" className="mt-0.5 accent-emerald-400" checked={form.supportsRefill}
          onChange={(event) => setForm({ ...form, supportsRefill: event.target.checked })} />
        <span><span className="block text-xs font-medium text-slate-300">Supports Refill</span>
          <span className="mt-1 block text-[11px] leading-4 text-slate-500">Completed provider orders can be refilled. Enables the Refill button on completed batches in the batch log.</span></span>
      </label>
      <div className="mt-5 flex gap-3"><button className="btn-primary" onClick={save}
        disabled={busy === "save" || !form.friendlyName || !form.providerId || form.maxUnits < form.minUnits || form.maxConcurrentOrders < 1}>{busy === "save" && <Spinner />}Save alias</button>
        <button className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button></div>
    </section>}
    {!services.length ? <EmptyState title="No service aliases" description="Map an external service ID to a friendly name, batch limits, and category." /> :
      <div className="panel overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left">
        <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-500"><tr>
          <th className="table-cell">Alias</th><th className="table-cell">Provider</th><th className="table-cell">Category</th>
          <th className="table-cell">External ID</th><th className="table-cell">Batch limits</th><th className="table-cell">Max in-flight</th>
          <th className="table-cell">Custom lines</th><th className="table-cell">Refills</th><th className="table-cell">Actions</th>
        </tr></thead><tbody className="divide-y divide-white/[0.05]">{services.map((service) => <tr key={service.id}>
          <td className="table-cell font-medium text-slate-200">{service.friendlyName}</td>
          <td className="table-cell text-slate-400">{service.providerName}</td>
          <td className="table-cell text-slate-400">{labels[service.category] ?? service.category}</td>
          <td className="table-cell font-mono text-slate-400">#{service.externalServiceId}</td>
          <td className="table-cell text-slate-400">{formatNumber(service.minUnits)} – {formatNumber(service.maxUnits)}</td>
          <td className="table-cell text-slate-400">{service.maxConcurrentOrders}</td>
          <td className="table-cell">{service.supportsCustomLines ? <span className="text-emerald-300">Supported</span> : <span className="text-slate-600">No</span>}</td>
          <td className="table-cell">{service.supportsRefill ? <span className="text-emerald-300">Supported</span> : <span className="text-slate-600">No</span>}</td>
          <td className="table-cell"><div className="flex gap-2"><button className="icon-button !h-8 !w-8" onClick={() => edit(service)}><Pencil className="h-3.5 w-3.5" /></button>
            <button className="icon-button !h-8 !w-8 hover:!text-rose-300" disabled={busy === service.id} onClick={() => remove(service)}>
              {busy === service.id ? <Spinner /> : <Trash2 className="h-3.5 w-3.5" />}</button></div></td>
        </tr>)}</tbody></table></div></div>}
    {message && <Toast message={message} onClose={() => setMessage("")} />}
    {error && <Toast message={error} kind="error" onClose={() => setError("")} />}
  </div>;
}
