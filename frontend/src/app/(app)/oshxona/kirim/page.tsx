"use client";

import { useState } from "react";
import { Alert, Button, Field, Input, Loading, Modal, MonthInput, NoAccess, PageHeader, Select, Stat, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, parseSum, qty, sum, todayIso, UNIT_LABELS } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { Ingredient } from "@/lib/types";

interface StockIn { id: number; ingredient: number; ingredient_name: string; unit: keyof typeof UNIT_LABELS; date: string; quantity: string; price: number; total: number; supplier: string }

export default function StockInPage() {
  const { can } = useAuth();
  const rw = can("kitchen", "rw");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const { data, error, reload } = useFetch<StockIn[]>(can("kitchen") ? `/kitchen/stock-in/?month=${month}` : null);
  const ings = useFetch<Ingredient[]>(rw ? "/kitchen/ingredients/" : null);
  const [form, setForm] = useState<{ ingredient: string; date: string; quantity: string; price: string; supplier: string } | null>(null);
  const [err, setErr] = useState("");

  if (!can("kitchen")) return <NoAccess />;
  const ing = ings.data?.find((i) => String(i.id) === form?.ingredient);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    try {
      await api("/kitchen/stock-in/", { method: "POST", body: { ...form, price: parseSum(form.price) } });
      setForm(null);
      reload();
      ings.reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (s: StockIn) => {
    if (!confirm(`${s.ingredient_name} kirimini o'chirasizmi? "Oziq-ovqat" xarajati ham o'chadi.`)) return;
    await api(`/kitchen/stock-in/${s.id}/`, { method: "DELETE" }).catch((e) => alert(e.message));
    reload();
  };

  return (
    <>
      <PageHeader title="Kirim">
        <MonthInput value={month} onChange={setMonth} />
        {rw && <Button onClick={() => { setErr(""); setForm({ ingredient: "", date: todayIso(), quantity: "", price: "", supplier: "" }); }}>Kirim qo&apos;shish</Button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <div className="mb-4 max-w-xs"><Stat label="Jami" value={sum(data.reduce((a, b) => a + b.total, 0))} /></div>
          <Table head={["Sana", "Masalliq", "Miqdor", "Narx", "Jami", "Kimdan", ""]} empty={data.length === 0}>
            {data.map((s) => (
              <tr key={s.id}>
                <td>{fmtDate(s.date)}</td>
                <td className="font-medium">{s.ingredient_name}</td>
                <td className="whitespace-nowrap">{qty(s.quantity)} {UNIT_LABELS[s.unit]}</td>
                <td className="whitespace-nowrap">{sum(s.price)}</td>
                <td className="whitespace-nowrap font-medium">{sum(s.total)}</td>
                <td className="text-slate-600">{s.supplier}</td>
                <td className="text-right">{rw && <button className="text-xs text-red-600 hover:underline" onClick={() => remove(s)}>O&apos;chirish</button>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
      {form && (
        <Modal title="Kirim" onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <Field label="Masalliq">
              <Select value={form.ingredient} onChange={(e) => setForm({ ...form, ingredient: e.target.value })} required placeholder="Tanlang"
                options={Object.fromEntries((ings.data ?? []).map((i) => [String(i.id), `${i.name} (${qty(i.stock)} ${UNIT_LABELS[i.unit]})`]))} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={`Miqdor${ing ? ` (${UNIT_LABELS[ing.unit]})` : ""}`}><Input type="number" step="0.001" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required /></Field>
              <Field label={`1 ${ing ? UNIT_LABELS[ing.unit] : "birlik"} narxi`}><Input inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required /></Field>
              <Field label="Sana"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
              <Field label="Kimdan"><Input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></Field>
            </div>
            {form.quantity && form.price && <p className="text-sm">Jami: <b>{sum(Math.round(Number(form.quantity) * parseSum(form.price)))}</b></p>}
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
