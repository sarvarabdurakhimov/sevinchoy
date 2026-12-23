"use client";

import { IconChevronLeft, IconChevronRight, IconCopy, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Alert, Button, Card, Loading, NoAccess, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, MEAL_TIME_LABELS, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { Dish, MenuItem } from "@/lib/types";

const DAYS = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const TIMES = ["breakfast", "lunch", "snack"] as const;

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function mondayOf(iso: string) {
  const wd = (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(iso, -wd);
}

export default function MenuPage() {
  const { can } = useAuth();
  const rw = can("menu", "rw");
  const [today] = useState(todayIso);
  const [monday, setMonday] = useState(() => mondayOf(today));
  const sat = addDays(monday, 5);
  const { data, error, reload } = useFetch<MenuItem[]>(can("menu") ? `/menu/?from=${monday}&to=${sat}` : null);
  const dishes = useFetch<Dish[]>(rw ? "/dishes/" : null);
  const [err, setErr] = useState("");

  if (!can("menu")) return <NoAccess />;

  const add = async (date: string, meal_time: string, dish: string) => {
    if (!dish) return;
    setErr("");
    try {
      await api("/menu/", { method: "POST", body: { date, meal_time, dish: Number(dish) } });
      reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (id: number) => {
    await api(`/menu/${id}/`, { method: "DELETE" });
    reload();
  };
  const copyPrevWeek = async () => {
    if (!confirm("O'tgan haftaning menyusi shu haftaga ko'chirilsinmi?")) return;
    const prev = await api<MenuItem[]>(`/menu/?from=${addDays(monday, -7)}&to=${addDays(sat, -7)}`);
    for (const m of prev) {
      await api("/menu/", { method: "POST", body: { date: addDays(m.date, 7), meal_time: m.meal_time, dish: m.dish } }).catch(() => {});
    }
    reload();
  };

  return (
    <>
      <PageHeader title="Menyu">
        <Button variant="secondary" onClick={() => setMonday(addDays(monday, -7))}><IconChevronLeft size={16} /></Button>
        <span className="text-sm font-medium">{fmtDate(monday)} – {fmtDate(sat)}</span>
        <Button variant="secondary" onClick={() => setMonday(addDays(monday, 7))}><IconChevronRight size={16} /></Button>
        {monday !== mondayOf(today) && <Button variant="ghost" onClick={() => setMonday(mondayOf(today))}>Bu hafta</Button>}
        {rw && <Button variant="secondary" onClick={copyPrevWeek}><IconCopy size={16} />Nusxa olish</Button>}
      </PageHeader>
      {(error || err) && <Alert>{error || err}</Alert>}
      {!data ? <Loading /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DAYS.map((name, i) => {
            const date = addDays(monday, i);
            const isToday = date === today;
            return (
              <Card key={date} className={isToday ? "ring-2 ring-emerald-400" : ""}>
                <div className="mb-3 flex items-baseline justify-between">
                  <div className="font-semibold">{name}{isToday && <span className="ml-2 text-xs text-emerald-600">bugun</span>}</div>
                  <div className="text-xs text-slate-500">{fmtDate(date)}</div>
                </div>
                {TIMES.map((t) => {
                  const items = data.filter((m) => m.date === date && m.meal_time === t);
                  return (
                    <div key={t} className="mb-2">
                      <div className="text-xs uppercase text-slate-400">{MEAL_TIME_LABELS[t]}</div>
                      {items.map((m) => (
                        <div key={m.id} className="flex items-center justify-between text-sm">
                          <span>{m.dish_name}</span>
                          {rw && <button className="text-slate-400 hover:text-red-600" onClick={() => remove(m.id)} aria-label="O'chirish"><IconX size={16} /></button>}
                        </div>
                      ))}
                      {!items.length && !rw && <div className="text-sm text-slate-400">—</div>}
                      {rw && (
                        <Select value="" onChange={(e) => add(date, t, e.target.value)} placeholder="Taom qo'shish" className="mt-1 !py-1 text-xs"
                          options={Object.fromEntries((dishes.data ?? []).filter((d) => d.meal_time === t).map((d) => [String(d.id), d.name]))} />
                      )}
                    </div>
                  );
                })}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
