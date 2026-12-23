"use client";

import { IconHistory, IconLogout, IconMenu2, IconSettings, IconUsers } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { NAV } from "@/lib/nav";
import { Loading } from "./ui";
import Bell from "./Bell";
import PasswordModal from "./PasswordModal";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { user, settings, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pwd, setPwd] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <Loading />;

  const groups = NAV[user.role];
  const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
  // Eng uzun mos keladigan havola faol (masalan /davomat/hisobot ochiqda /davomat faol emas)
  const activeHref = hrefs.filter((h) => (h === "/" ? pathname === "/" : pathname === h || pathname.startsWith(h + "/")))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 transform flex-col border-r border-slate-200 bg-white transition md:static md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="shrink-0 border-b border-slate-200 px-5 py-4">
          <div className="text-lg font-bold text-emerald-700">{settings?.name || "Bog'cha"}</div>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto p-3">
          {groups.map((g, gi) => (
            <div key={gi}>
              {g.title && <div className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{g.title}</div>}
              <div className="space-y-0.5">
                {g.items.map((i) => (
                  <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${activeHref === i.href ? "bg-emerald-50 font-medium text-emerald-700" : "text-slate-600 hover:bg-slate-100"}`}>
                    <i.icon size={18} stroke={1.75} className="shrink-0" />
                    {i.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={() => setOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:px-6">
          <button className="rounded p-2 text-slate-600 hover:bg-slate-100 md:hidden" onClick={() => setOpen(true)} aria-label="Menyu"><IconMenu2 size={22} /></button>
          <div className="ml-auto flex items-center gap-2 md:gap-4">
            {user.role === "director" && (
              <div className="flex items-center gap-1">
                {([["/foydalanuvchilar", IconUsers, "Foydalanuvchilar"], ["/sozlamalar", IconSettings, "Sozlamalar"], ["/tarix", IconHistory, "Tarix"]] as const).map(([href, Icon, label]) => (
                  <Link key={href} href={href} title={label} aria-label={label}
                    className={`rounded-lg p-2 hover:bg-slate-100 ${pathname === href ? "bg-emerald-50 text-emerald-700" : "text-slate-600"}`}><Icon size={20} /></Link>
                ))}
              </div>
            )}
            <Bell />
            <button onClick={() => setPwd(true)} title="Parolni o'zgartirish" className="rounded-lg px-2 py-1 text-right hover:bg-slate-100">
              <div className="text-sm font-medium text-slate-800">{user.full_name}</div>
              <div className="hidden text-xs text-slate-500 sm:block">{user.role_display}</div>
            </button>
            <button onClick={async () => { await logout(); router.replace("/login"); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50" title="Chiqish">
              <IconLogout size={16} /><span className="hidden sm:inline">Chiqish</span>
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-3 md:p-6">{children}</main>
        {pwd && <PasswordModal onClose={() => setPwd(false)} />}
      </div>
    </div>
  );
}
