"use client";

import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BatchDto } from "@/lib/client-types";
import { formatDate, formatNumber } from "@/lib/utils";

export function ScheduleChart({ batches, compact = false }: { batches: BatchDto[]; compact?: boolean }) {
  let cumulative = 0;
  const data = batches.map((batch) => {
    cumulative += batch.plannedUnits;
    return {
      sequence: batch.sequenceNumber,
      time: formatDate(batch.scheduledFor),
      units: batch.plannedUnits,
      cumulative,
    };
  });
  if (!data.length) return null;
  return <div className={compact ? "h-48 w-full" : "h-72 w-full"}>
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 12, right: 0, left: -12, bottom: 0 }}>
        <CartesianGrid stroke="rgba(148,163,184,.08)" vertical={false} />
        <XAxis dataKey="time" tick={{ fill: "#64748b", fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={55} />
        <YAxis yAxisId="units" tick={{ fill: "#64748b", fontSize: 10 }} tickLine={false} axisLine={false} width={55} />
        <YAxis yAxisId="total" orientation="right" hide />
        <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, fontSize: 12 }}
          labelStyle={{ color: "#94a3b8", marginBottom: 6 }}
          formatter={(value) => formatNumber(Number(value))} />
        <Bar yAxisId="units" dataKey="units" name="Batch units" fill="#34d399" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        <Line yAxisId="total" dataKey="cumulative" name="Cumulative units" stroke="#818cf8" strokeWidth={2} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}

export function CurveGlyph({ curve }: { curve: "linear" | "front_loaded" }) {
  return <svg viewBox="0 0 96 32" className="h-8 w-24" aria-label={`${curve} curve`}>
    <path d="M0 28H96M0 4V28" stroke="rgba(148,163,184,.15)" fill="none" />
    <path d={curve === "front_loaded" ? "M2 26C12 5 23 5 34 12C50 21 69 24 94 26" : "M2 26L94 5"}
      stroke={curve === "front_loaded" ? "#818cf8" : "#34d399"} strokeWidth="2" fill="none" />
  </svg>;
}
