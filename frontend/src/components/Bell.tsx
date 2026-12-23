"use client";

import { IconBell } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Item { key: string; level: "red" | "amber" | "blue"; text: string; href: string }
const DOT = { red: "bg-red-500", amber: "bg-amber-500", blue: "bg-sky-500" };

export default function Bell() {
  const pathname = usePathname();
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);

  // Sahifa almashganda va har daqiqada yangilanadi
  useEffect(() => {
    let off = false;
    const load = () => api<{ items: Item[] }>("/notifications/").then((d) => !off && setItems(d.items)).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { off = true; clearInterval(t); };
  }, [pathname]);

  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} title="Bildirishnomalar" aria-label={`Bildirishnomalar: ${items.length}`} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100">
        <IconBell size={20} />
        {items.length > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-medium text-white">{items.length}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-3 top-16 z-50 max-h-[70dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80">
            {items.length === 0 && <div className="px-4 py-3 text-sm text-slate-500">Yangilik yo&apos;q</div>}
            {items.map((i) => (
              <Link key={i.key} href={i.href} onClick={() => setOpen(false)} className="flex items-start gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[i.level]}`} />{i.text}
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
