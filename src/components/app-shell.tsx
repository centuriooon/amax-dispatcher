"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Layers3, LogOut, Radio, Rocket, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/launch", label: "Launch Campaign", icon: Rocket },
  { href: "/bundle", label: "Bundle Launcher", icon: Layers3 },
  { href: "/campaigns", label: "Campaigns & Logs", icon: Activity },
  { href: "/services", label: "Services & Providers", icon: Settings2 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/login") return children;
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }
  return <div className="min-h-screen">
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[0.07] bg-slate-950/65 p-5 backdrop-blur-xl lg:flex">
      <Link href="/launch" className="flex items-center gap-3 px-2 py-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400 font-bold text-emerald-950">A</div>
        <div><div className="text-sm font-bold tracking-[0.22em] text-white">AMAX</div>
          <div className="text-[10px] text-slate-500">Campaign operations</div></div>
      </Link>
      <nav className="mt-8 space-y-1.5">
        {navigation.map(({ href, label, icon: Icon }) => <Link key={href} href={href}
          className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
            pathname.startsWith(href) ? "bg-emerald-400/10 font-medium text-emerald-300" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200")}>
          <Icon className="h-4 w-4" />{label}
        </Link>)}
      </nav>
      <div className="mt-auto space-y-3">
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300"><Radio className="h-3.5 w-3.5 text-emerald-400" />Dispatcher enabled</div>
          <p className="mt-1.5 text-[10px] leading-4 text-slate-500">Checks schedules and provider status every 30 seconds.</p>
        </div>
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:bg-white/[0.04] hover:text-slate-200"><LogOut className="h-4 w-4" />Sign out</button>
      </div>
    </aside>
    <div className="sticky top-0 z-30 border-b border-white/[0.07] bg-slate-950/85 px-4 py-3 backdrop-blur-xl lg:hidden">
      <div className="flex items-center justify-between"><Link href="/launch" className="font-bold tracking-[0.2em] text-white">AMAX</Link>
        <button onClick={logout} aria-label="Sign out"><LogOut className="h-4 w-4 text-slate-400" /></button></div>
      <nav className="mt-3 flex gap-2 overflow-x-auto pb-1">{navigation.map(({ href, label, icon: Icon }) =>
        <Link key={href} href={href} className={cn("flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs",
          pathname.startsWith(href) ? "bg-emerald-400/10 text-emerald-300" : "text-slate-400")}><Icon className="h-3.5 w-3.5" />{label}</Link>)}
      </nav>
    </div>
    <main className="mx-auto max-w-[1500px] px-4 py-7 sm:px-6 sm:py-9 lg:ml-64 lg:px-9">{children}</main>
  </div>;
}
