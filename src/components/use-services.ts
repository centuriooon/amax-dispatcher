"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client";
import { CategoryLabels, ServiceDto } from "@/lib/client-types";
import { DEFAULT_CATEGORY_LABELS } from "@/lib/constants";

export function useServices() {
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [labels, setLabels] = useState<CategoryLabels>(DEFAULT_CATEGORY_LABELS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [serviceData, labelData] = await Promise.all([
        apiFetch<{ services: ServiceDto[] }>("/api/services"),
        apiFetch<{ labels: CategoryLabels }>("/api/settings/categories"),
      ]);
      setServices(serviceData.services);
      setLabels(labelData.labels);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load services.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { services, labels, loading, error, reload: load };
}
