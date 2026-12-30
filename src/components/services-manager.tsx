"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client";
import { CategoryLabels, ProviderDto, ServiceDto } from "@/lib/client-types";
import { PageHeader, Spinner } from "@/components/ui";
import { ProviderManager } from "@/components/provider-manager";
import { ServiceManager } from "@/components/service-manager";
import { CategorySettings } from "@/components/category-settings";
import { cn } from "@/lib/utils";

export function ServicesManager() {
  const [providers, setProviders] = useState<ProviderDto[]>([]);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [labels, setLabels] = useState<CategoryLabels>({});
  const [tab, setTab] = useState("providers");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [providerData, serviceData, labelData] = await Promise.all([
        apiFetch<{ providers: ProviderDto[] }>("/api/providers"),
        apiFetch<{ services: ServiceDto[] }>("/api/services"),
        apiFetch<{ labels: CategoryLabels }>("/api/settings/categories"),
      ]);
      setProviders(providerData.providers); setServices(serviceData.services); setLabels(labelData.labels); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load settings."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return <>
    <PageHeader eyebrow="Configuration" title="Services & Providers"
      description="Keep provider credentials private and map raw external service IDs to clear team-friendly aliases." />
    <div className="mb-6 flex gap-1 rounded-xl border border-white/[0.07] bg-slate-950/40 p-1 sm:w-fit">
      {[["providers", "Providers"], ["services", "Service aliases"], ["categories", "Category labels"]].map(([value, label]) =>
        <button key={value} onClick={() => setTab(value)} className={cn("flex-1 rounded-lg px-4 py-2 text-xs transition sm:flex-none",
          tab === value ? "bg-white/[0.08] text-white" : "text-slate-500")}>{label}</button>)}
    </div>
    {error && <p className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-300">{error}</p>}
    {loading ? <div className="flex justify-center py-20"><Spinner className="h-6 w-6" /></div> : <>
      {tab === "providers" && <ProviderManager providers={providers} reload={load} />}
      {tab === "services" && <ServiceManager services={services} providers={providers} labels={labels} reload={load} />}
      {tab === "categories" && <CategorySettings initialLabels={labels} onSaved={setLabels} />}
    </>}
  </>;
}
