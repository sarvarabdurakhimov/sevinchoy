"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Card, Input, LinkButton, Loading, NoAccess, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ageText, fmtDate, sum } from "@/lib/format";
import type { Child } from "@/lib/types";

export default function ChildrenPage() {
  const { can } = useAuth();
  const [state, setState] = useState<"active" | "left">("active");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Child[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!can("children")) return;
    const t = setTimeout(() => {
      api<Child[]>(`/children/?state=${state}&q=${encodeURIComponent(q)}`).then(setItems).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [state, q, can]);

  if (!can("children")) return <NoAccess />;

  return (
    <>
      <PageHeader title="Bolalar">
        {can("children", "rw") && <LinkButton href="/bolalar/yangi">Bola qo&apos;shish</LinkButton>}
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
          {(["active", "left"] as const).map((s) => (
            <button key={s} onClick={() => { setState(s); setItems(null); }}
              className={`rounded-md px-4 py-1.5 text-sm ${state === s ? "bg-emerald-600 text-white" : "text-slate-600"}`}>
              {s === "active" ? "Faol" : "Ketganlar"}
            </button>
          ))}
        </div>
        <Input placeholder="Qidirish" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        {items && <span className="text-sm text-slate-500">{items.length} ta</span>}
      </div>
      {error && <Alert>{error}</Alert>}
      {!items ? <Loading /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">F.I.</th>
                <th className="px-4 py-3">Yoshi</th>
                <th className="px-4 py-3">Ota-ona</th>
                <th className="px-4 py-3">Telefon</th>
                {state === "active" ? <th className="px-4 py-3 text-right">Oylik to&apos;lov</th> : <><th className="px-4 py-3">Ketgan sana</th><th className="px-4 py-3">Sabab</th></>}
              </tr>
            </thead>
            <tbody>
              {items.map((c, i) => (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-400">{i + 1}</td>
                  <td className="px-4 py-3"><Link href={`/bolalar/${c.id}`} className="font-medium text-emerald-700 hover:underline">{c.full_name}</Link></td>
                  <td className="px-4 py-3">{ageText(c.birth_date)}</td>
                  <td className="px-4 py-3">{c.parent_name}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{c.phone}</td>
                  {state === "active"
                    ? <td className="px-4 py-3 text-right whitespace-nowrap">{sum(c.monthly_fee)}</td>
                    : <><td className="px-4 py-3">{fmtDate(c.left_date)}</td><td className="px-4 py-3">{c.left_reason}</td></>}
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">Hech narsa topilmadi</td></tr>}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
