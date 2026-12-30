"use client";

import { FormEvent, useState } from "react";
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, next }),
      });
      const data = await response.json() as { error?: string; redirectTo?: string };
      if (!response.ok) throw new Error(data.error || "Login failed.");
      router.replace(data.redirectTo || "/launch");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Login failed.");
      setLoading(false);
    }
  }
  return <form onSubmit={submit} className="panel w-full max-w-md p-7 sm:p-9">
    <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10">
      <LockKeyhole className="h-5 w-5 text-emerald-300" />
    </div>
    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-400">Private workspace</p>
    <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white">Welcome back</h1>
    <p className="mt-2 text-sm leading-6 text-slate-400">Enter the shared team password to access the campaign dispatcher.</p>
    <label className="label mt-7" htmlFor="password">Password</label>
    <div className="relative">
      <input id="password" className="input pr-11" type={show ? "text" : "password"} value={password}
        onChange={(event) => setPassword(event.target.value)} autoFocus autoComplete="current-password" required />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
    {error && <p role="alert" className="mt-3 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-300">{error}</p>}
    <button className="btn-primary mt-5 w-full" disabled={loading || !password}>
      {loading ? <Spinner /> : <ShieldCheck className="h-4 w-4" />}Unlock dashboard
    </button>
    <p className="mt-6 text-center text-[11px] text-slate-600">Protected by a signed, HTTP-only session.</p>
  </form>;
}
