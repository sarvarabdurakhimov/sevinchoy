"use client";

import { IconAlertTriangle } from "@tabler/icons-react";
import { useState } from "react";
import { Alert, Badge, Button, Card, Input, Loading, Modal, NoAccess, PageHeader, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { MEAL_TIME_LABELS, qty, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { MealTime } from "@/lib/types";

interface Need { ingredient: number; name: string; unit: string; per_portion: string; quantity: string; stock: string; enough: boolean }
interface Suggest { allergies: { child: string; allergies: string }[]; children: number; staff: number; portions: number; menu: { meal_time: MealTime; dish: number; dish_name: string; cooked: boolean; ingredients: Need[] }[] }
interface Meal { id: number; dish: number; dish_name: string; portions: number; cooked_by_name: string | null; items: { id: number; ingredient: number; name: string; unit: string; quantity: string }[] }
interface CookForm { mealId?: number; dish: number; dish_name: string; portions: string; items: { ingredient: number; name: string; unit: string; per_portion?: string; quantity: string }[] }

export default function CookPage() {
  const { can } = useAuth();
  const rw = can("kitchen", "rw");
  const [today] = useState(todayIso);
  const [date, setDate] = useState(today);
  const sug = useFetch<Suggest>(can("kitchen") ? `/kitchen/suggest/?date=${date}` : null);
  const meals = useFetch<Meal[]>(can("kitchen") ? `/kitchen/meals/?date=${date}` : null);
  const [form, setForm] = useState<CookForm | null>(null);
  const [err, setErr] = useState("");

  if (!can("kitchen")) return <NoAccess />;

  const reload = () => { sug.reload(); meals.reload(); };

  const setPortions = (v: string) => {
    if (!form) return;
    const n = Number(v) || 0;
    // Porsiya o'zgarsa retsept bo'yicha qayta hisoblanadi
    setForm({ ...form, portions: v, items: form.items.map((i) => (i.per_portion ? { ...i, quantity: qty((Number(i.per_portion) * n).toFixed(3)) } : i)) });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    const body = { date, dish: form.dish, portions: Number(form.portions), items: form.items.map((i) => ({ ingredient: i.ingredient, quantity: i.quantity || "0" })) };
    try {
      await api(form.mealId ? `/kitchen/meals/${form.mealId}/adjust/` : "/kitchen/meals/", { method: "POST", body });
      setForm(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };

  const cancelMeal = async (m: Meal) => {
    if (!confirm(`"${m.dish_name}" bekor qilinsinmi? Masalliqlar omborga qaytadi.`)) return;
    await api(`/kitchen/meals/${m.id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      <PageHeader title="Ovqat">
        <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="w-auto" />
      </PageHeader>
      {sug.error && <Alert>{sug.error}</Alert>}
      {!sug.data ? <Loading /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label="Bolalar" value={sug.data.children} color="text-emerald-600" />
            <Stat label="Xodimlar" value={sug.data.staff} />
            <Stat label="Porsiya" value={sug.data.portions} color="text-sky-700" />
          </div>
          {sug.data.children === 0 && <Alert kind="warning">Davomat belgilanmagan</Alert>}

          {sug.data.allergies.length > 0 && <Alert kind="warning"><b>Allergiya:</b> {sug.data.allergies.map((a) => `${a.child} — ${a.allergies}`).join("; ")}</Alert>}

          <h2 className="mb-3 text-lg font-semibold">Menyu</h2>
          {sug.data.menu.length === 0 && <Card><p className="text-sm text-slate-500">Bo&apos;sh</p></Card>}
          <div className="grid gap-4 lg:grid-cols-3">
            {sug.data.menu.map((m) => (
              <Card key={`${m.meal_time}-${m.dish}`}>
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase text-slate-400">{MEAL_TIME_LABELS[m.meal_time]}</div>
                    <div className="font-semibold">{m.dish_name}</div>
                  </div>
                  {m.cooked ? <Badge color="green">Tayyor</Badge> : <Badge color="amber">Kutilmoqda</Badge>}
                </div>
                <ul className="mb-3 space-y-1 text-sm">
                  {m.ingredients.map((i) => (
                    <li key={i.ingredient} className="flex justify-between">
                      <span>{i.name}</span>
                      <span className={i.enough ? "" : "font-medium text-red-600"} title={`Omborda: ${qty(i.stock)}`}>{qty(i.quantity)} {i.unit}{!i.enough && <IconAlertTriangle size={14} className="ml-1 inline" />}</span>
                    </li>
                  ))}
                </ul>
                {rw && !m.cooked && (
                  <Button className="w-full" onClick={() => {
                    setErr("");
                    setForm({ dish: m.dish, dish_name: m.dish_name, portions: String(sug.data!.portions),
                      items: m.ingredients.map((i) => ({ ingredient: i.ingredient, name: i.name, unit: i.unit, per_portion: i.per_portion, quantity: qty(i.quantity) })) });
                  }}>Tayyorlash</Button>
                )}
              </Card>
            ))}
          </div>

          <h2 className="mb-3 mt-8 text-lg font-semibold">Tayyor</h2>
          {!meals.data ? <Loading /> : meals.data.length === 0 ? <p className="text-sm text-slate-500">—</p> : (
            <div className="grid gap-4 lg:grid-cols-3">
              {meals.data.map((m) => (
                <Card key={m.id}>
                  <div className="font-semibold">{m.dish_name}</div>
                  <div className="mb-2 text-xs text-slate-500">{m.portions} porsiya · {m.cooked_by_name}</div>
                  <ul className="mb-3 space-y-1 text-sm">
                    {m.items.map((i) => <li key={i.id} className="flex justify-between"><span>{i.name}</span><span>{qty(i.quantity)} {i.unit}</span></li>)}
                  </ul>
                  {rw && (
                    <div className="flex gap-2">
                      <Button variant="secondary" className="flex-1" onClick={() => { setErr(""); setForm({ mealId: m.id, dish: m.dish, dish_name: m.dish_name, portions: String(m.portions), items: m.items.map((i) => ({ ...i, quantity: qty(i.quantity) })) }); }}>Tuzatish</Button>
                      <Button variant="ghost" className="text-red-600" onClick={() => cancelMeal(m)}>Bekor</Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {form && (
        <Modal title={form.dish_name} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <label className="block text-sm font-medium">Porsiya
              <Input type="number" min={1} value={form.portions} onChange={(e) => setPortions(e.target.value)} required className="mt-1" />
            </label>
            <div>
              <div className="mb-1 text-sm font-medium">Masalliqlar</div>
              <div className="space-y-2">
                {form.items.map((i, k) => (
                  <div key={i.ingredient} className="flex items-center gap-2 text-sm">
                    <span className="flex-1">{i.name}</span>
                    <Input type="number" step="0.001" min={0} value={i.quantity} className="w-28"
                      onChange={(e) => setForm({ ...form, items: form.items.map((x, j) => (j === k ? { ...x, quantity: e.target.value, per_portion: undefined } : x)) })} />
                    <span className="w-10 text-slate-500">{i.unit}</span>
                  </div>
                ))}
              </div>
            </div>
            <Button type="submit">Tasdiqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
