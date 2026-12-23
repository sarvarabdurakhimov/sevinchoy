"use client";

import { IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Alert, Badge, Button, Card, Field, Input, Loading, Modal, NoAccess, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { MEAL_TIME_LABELS, qty, UNIT_LABELS } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { Dish, Ingredient, MealTime } from "@/lib/types";

interface Form { id?: number; name: string; meal_time: MealTime; ingredients: { ingredient: string; quantity: string }[] }

export default function DishesPage() {
  const { can } = useAuth();
  const rw = can("dishes", "rw");
  const { data, error, reload } = useFetch<Dish[]>(can("dishes") ? "/dishes/" : null);
  const ings = useFetch<Ingredient[]>(rw ? "/kitchen/ingredients/" : null);
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState("");

  if (!can("dishes")) return <NoAccess />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    const { id, ...rest } = form;
    const body = { ...rest, ingredients: rest.ingredients.filter((i) => i.ingredient).map((i) => ({ ingredient: Number(i.ingredient), quantity: i.quantity })) };
    try {
      await api(id ? `/dishes/${id}/` : "/dishes/", { method: id ? "PUT" : "POST", body });
      setForm(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (d: Dish) => {
    if (!confirm(`"${d.name}" o'chirilsinmi?`)) return;
    await api(`/dishes/${d.id}/`, { method: "DELETE" }).catch((e) => alert(e.message));
    reload();
  };
  const ingOptions = Object.fromEntries((ings.data ?? []).map((i) => [String(i.id), `${i.name} (${UNIT_LABELS[i.unit]})`]));
  const setItem = (k: number, p: Partial<Form["ingredients"][number]>) => form && setForm({ ...form, ingredients: form.ingredients.map((x, j) => (j === k ? { ...x, ...p } : x)) });

  return (
    <>
      <PageHeader title="Taomlar">
        {rw && <Button onClick={() => { setErr(""); setForm({ name: "", meal_time: "lunch", ingredients: [{ ingredient: "", quantity: "" }] }); }}>Taom qo&apos;shish</Button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        (["breakfast", "lunch", "snack"] as const).map((mt) => {
          const list = data.filter((d) => d.meal_time === mt);
          if (!list.length) return null;
          return (
            <div key={mt} className="mb-6">
              <h2 className="mb-3 text-lg font-semibold">{MEAL_TIME_LABELS[mt]}</h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {list.map((d) => (
                  <Card key={d.id}>
                    <div className="mb-2 flex items-start justify-between">
                      <div className="font-semibold">{d.name}</div>
                      <Badge color="blue">{d.meal_time_display}</Badge>
                    </div>
                    <div className="mb-1 text-xs text-slate-500">1 porsiya:</div>
                    <ul className="space-y-0.5 text-sm">
                      {d.ingredients.map((i) => <li key={i.ingredient} className="flex justify-between"><span>{i.name}</span><span>{qty(i.quantity)} {UNIT_LABELS[i.unit as keyof typeof UNIT_LABELS]}</span></li>)}
                    </ul>
                    {rw && (
                      <div className="mt-3 flex gap-2">
                        <Button variant="secondary" onClick={() => { setErr(""); setForm({ id: d.id, name: d.name, meal_time: d.meal_time, ingredients: d.ingredients.map((i) => ({ ingredient: String(i.ingredient), quantity: qty(i.quantity) })) }); }}>Tahrirlash</Button>
                        <Button variant="ghost" className="text-red-600" onClick={() => remove(d)}>O&apos;chirish</Button>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          );
        })
      )}
      {data?.length === 0 && <Card><p className="text-sm text-slate-500">Taom yo&apos;q</p></Card>}
      {form && (
        <Modal title={form.id ? form.name : "Taom"} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Nomi"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
              <Field label="Turi"><Select value={form.meal_time} onChange={(e) => setForm({ ...form, meal_time: e.target.value as MealTime })} options={MEAL_TIME_LABELS} /></Field>
            </div>
            <div>
              <div className="mb-1 text-sm font-medium">Retsept (1 porsiya)</div>
              <div className="space-y-2">
                {form.ingredients.map((i, k) => (
                  <div key={k} className="flex gap-2">
                    <Select value={i.ingredient} onChange={(e) => setItem(k, { ingredient: e.target.value })} options={ingOptions} placeholder="Masalliq" className="flex-1" />
                    <Input type="number" step="0.001" min={0} value={i.quantity} onChange={(e) => setItem(k, { quantity: e.target.value })} placeholder="0.05" className="w-28" required={!!i.ingredient} />
                    <button type="button" className="px-2 text-slate-400 hover:text-red-600" onClick={() => setForm({ ...form, ingredients: form.ingredients.filter((_, j) => j !== k) })} aria-label="O'chirish"><IconX size={16} /></button>
                  </div>
                ))}
              </div>
              <Button type="button" variant="ghost" className="mt-2" onClick={() => setForm({ ...form, ingredients: [...form.ingredients, { ingredient: "", quantity: "" }] })}>Masalliq qo&apos;shish</Button>
            </div>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
