"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { CategoryLabels } from "@/lib/client-types";
import { CATEGORIES } from "@/lib/constants";
import { Spinner, Toast } from "@/components/ui";

export function CategorySettings({ initialLabels, onSaved }: {
  initialLabels: CategoryLabels; onSaved: (labels: CategoryLabels) => void;
}) {
  const [labels, setLabels] = useState(initialLabels);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function save() {
    setSaving(true); setError("");
    try {
      const data = await apiFetch<{ labels: CategoryLabels }>("/api/settings/categories", {
        method: "PUT", body: JSON.stringify({ labels }),
      });
      onSaved(data.labels); setMessage("Category display names saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save labels."); }
    finally { setSaving(false); }
  }
  return <section className="panel max-w-3xl p-5 sm:p-6">
    <h2 className="font-medium text-white">Category display names</h2>
    <p className="mt-1 text-xs leading-5 text-slate-500">These labels replace Type_1 through Type_7 throughout service dropdowns. Raw enum values remain stable in the database.</p>
    <div className="mt-6 grid gap-4 sm:grid-cols-2">{CATEGORIES.map((category) => <div key={category}>
      <label className="label">{category}</label><input className="input" maxLength={80} required value={labels[category] ?? ""}
        onChange={(event) => setLabels((current) => ({ ...current, [category]: event.target.value }))} />
    </div>)}</div>
    <button className="btn-primary mt-6" onClick={save} disabled={saving || CATEGORIES.some((category) => !labels[category]?.trim())}>
      {saving ? <Spinner /> : <Save className="h-4 w-4" />}Save category labels</button>
    {message && <Toast message={message} onClose={() => setMessage("")} />}
    {error && <Toast message={error} kind="error" onClose={() => setError("")} />}
  </section>;
}
