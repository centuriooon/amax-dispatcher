"use client";

import { useState } from "react";
import { Pause, Play, Square } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { CampaignDto } from "@/lib/client-types";
import { Spinner, Toast } from "@/components/ui";

export function CampaignActions({ campaign, onUpdated }: {
  campaign: CampaignDto; onUpdated: (campaign: CampaignDto) => void;
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function run(action: "pause" | "resume" | "cancel") {
    if (action === "cancel" && !window.confirm("Cancel all pending batches? Already-submitted provider orders cannot be canceled and will continue to be polled.")) return;
    setBusy(action); setError("");
    try {
      const data = await apiFetch<{ campaign: CampaignDto }>(`/api/campaigns/${campaign.id}/action`, {
        method: "POST", body: JSON.stringify({ action }),
      });
      onUpdated(data.campaign);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Action failed."); }
    finally { setBusy(""); }
  }
  return <>
    <div className="flex items-center gap-2">
      {campaign.status === "active" && <button className="btn-secondary !px-3 !py-2 !text-xs" disabled={Boolean(busy)} onClick={() => run("pause")}>
        {busy === "pause" ? <Spinner /> : <Pause className="h-3.5 w-3.5" />}Pause</button>}
      {campaign.status === "paused" && <button className="btn-secondary !px-3 !py-2 !text-xs" disabled={Boolean(busy)} onClick={() => run("resume")}>
        {busy === "resume" ? <Spinner /> : <Play className="h-3.5 w-3.5" />}Resume</button>}
      {!["completed", "canceled"].includes(campaign.status) && <button className="btn-danger" disabled={Boolean(busy)} onClick={() => run("cancel")}>
        {busy === "cancel" ? <Spinner /> : <Square className="h-3.5 w-3.5" />}Cancel</button>}
    </div>
    {error && <Toast message={error} kind="error" onClose={() => setError("")} />}
  </>;
}
