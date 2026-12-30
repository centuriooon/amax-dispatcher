"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, WalletCards } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { ProviderDto } from "@/lib/client-types";
import { EmptyState, Spinner, Toast } from "@/components/ui";

const blank = { name: "", apiUrl: "", apiKey: "" };

export function ProviderManager({ providers, reload }: { providers: ProviderDto[]; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState("");
  const [balances, setBalances] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  function edit(provider?: ProviderDto) {
    setEditing(provider?.id ?? "new");
    setForm(provider ? { name: provider.name, apiUrl: provider.apiUrl, apiKey: "" } : blank);
  }
  async function save() {
    setBusy("save"); setError("");
    try {
      await apiFetch(editing === "new" ? "/api/providers" : `/api/providers/${editing}`, {
        method: editing === "new" ? "POST" : "PATCH", body: JSON.stringify(form),
      });
      setEditing(null); setForm(blank); await reload(); setMessage("Provider saved. The API key remains private.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Provider could not be saved."); }
    finally { setBusy(""); }
  }
  async function balance(provider: ProviderDto) {
    setBusy(`balance-${provider.id}`);
    try {
      const data = await apiFetch<{ balance: unknown }>(`/api/providers/${provider.id}/balance`, { method: "POST" });
      setBalances((current) => ({ ...current, [provider.id]: JSON.stringify(data.balance) }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Balance test failed."); }
    finally { setBusy(""); }
  }
  async function remove(provider: ProviderDto) {
    if (!window.confirm(`Delete provider ${provider.name}?`)) return;
    setBusy(`delete-${provider.id}`);
    try { await apiFetch(`/api/providers/${provider.id}`, { method: "DELETE" }); await reload(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Provider could not be deleted."); }
    finally { setBusy(""); }
  }
  return <div className="space-y-5">
    <div className="flex justify-end"><button className="btn-primary" onClick={() => edit()}><Plus className="h-4 w-4" />Add provider</button></div>
    {editing && <section className="panel border-emerald-400/20 p-5 sm:p-6">
      <h2 className="mb-5 text-sm font-medium text-white">{editing === "new" ? "Add provider" : "Edit provider"}</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <div><label className="label">Provider name</label><input className="input" placeholder="MTP" value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })} /></div>
        <div><label className="label">API URL</label><input className="input" type="url" placeholder="https://provider.example/api/v2" value={form.apiUrl}
          onChange={(event) => setForm({ ...form, apiUrl: event.target.value })} /></div>
        <div><label className="label">API key {editing !== "new" && <span className="text-slate-600">(blank keeps current)</span>}</label>
          <input className="input" type="password" name="provider-api-key" autoComplete="new-password"
            data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-form-type="other"
            autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder={editing === "new" ? "Server-side storage only" : "••••••••"} value={form.apiKey}
            onChange={(event) => setForm({ ...form, apiKey: event.target.value })} /></div>
      </div><div className="mt-5 flex gap-3"><button className="btn-primary" onClick={save}
        disabled={busy === "save" || !form.name || !form.apiUrl || (editing === "new" && !form.apiKey)}>{busy === "save" && <Spinner />}Save provider</button>
        <button className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button></div>
    </section>}
    {!providers.length ? <EmptyState title="No providers configured" description="Add your first provider API endpoint and private key to begin." /> :
      <div className="grid gap-4 lg:grid-cols-2">{providers.map((provider) => <article key={provider.id} className="panel p-5">
        <div className="flex items-start justify-between"><div><h3 className="font-medium text-white">{provider.name}</h3>
          <p className="mt-1 break-all text-xs text-slate-500">{provider.apiUrl}</p></div>
          <div className="flex gap-2"><button className="icon-button" onClick={() => edit(provider)}><Pencil className="h-3.5 w-3.5" /></button>
            <button className="icon-button hover:!text-rose-300" onClick={() => remove(provider)}><Trash2 className="h-3.5 w-3.5" /></button></div></div>
        <div className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.07] bg-slate-950/40 p-3">
          <div><div className="text-[10px] uppercase tracking-wider text-slate-600">Saved credential</div>
            <div className="mt-1 font-mono text-sm tracking-wider text-slate-300">{provider.maskedApiKey}</div></div>
          <span className="text-xs text-slate-500">{provider.serviceCount} services</span></div>
        <div className="mt-4 flex items-center gap-3"><button className="btn-secondary !py-2 !text-xs" onClick={() => balance(provider)} disabled={busy === `balance-${provider.id}`}>
          {busy === `balance-${provider.id}` ? <Spinner /> : <WalletCards className="h-3.5 w-3.5" />}Test Balance</button>
          {balances[provider.id] && <span className="truncate font-mono text-xs text-emerald-300">{balances[provider.id]}</span>}</div>
      </article>)}</div>}
    {message && <Toast message={message} onClose={() => setMessage("")} />}
    {error && <Toast message={error} kind="error" onClose={() => setError("")} />}
  </div>;
}
