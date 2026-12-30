import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/launch" } = await searchParams;
  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
    <div className="absolute left-8 top-8 flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400 font-bold text-emerald-950">A</div>
      <span className="text-sm font-bold tracking-[0.22em] text-white">AMAX</span>
    </div>
    <div className="pointer-events-none absolute h-96 w-96 rounded-full bg-emerald-500/[0.06] blur-3xl" />
    <LoginForm next={next} />
  </main>;
}
