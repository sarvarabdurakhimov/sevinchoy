"use client";

import { useState } from "react";
import { Alert, Badge, Button, Field, Input, Loading, Modal, MonthInput, NoAccess, PageHeader, Select, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, qty, todayIso, UNIT_LABELS } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { Ingredient } from "@/lib/types";

interface StockOut { id: number; ingredient_name: string; unit: keyof typeof UNIT_LABELS; date: string; quantity: string; reason: string; reason_display: string; meal: number | null; note: string }

export default function StockOutPage() {
  const { can } = useAuth();
  const rw = can("kitchen", "rw");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [showMeals, setShowMeals] = useState(false);
  const { data, error, reload } = useFetch<StockOut[]>(can("kitchen") ? `/kitchen/stock-out/?month=${month}` : null);
  const ings = useFetch<Ingredient[]>(rw ? "/kitchen/ingredients/" : null);
  const [form, setForm] = useState<{ ingredient: string; date: string; quantity: string; reason: string; note: string } | null>(null);
  const [err, setErr] = useState("");

  if (!can("kitchen")) return <NoAccess />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    try {
      await api("/kitchen/stock-out/", { method: "POST", body: form });
      setForm(null);
      reload();
      ings.reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (s: StockOut) => {
    if (!confirm("O'chirasizmi? Masalliq omborga qaytadi.")) return;
    await api(`/kitchen/stock-out/${s.id}/`, { method: "DELETE" }).catch((e) => alert(e.message));
    reload();
  };

  const rows = (data ?? []).filter((s) => showMeals || s.reason !== "meal");

  return (
    <>
      <PageHeader title="Chiqim">
        <MonthInput value={month} onChange={setMonth} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showMeals} onChange={(e) => setShowMeals(e.target.checked)} /> Ovqat ham</label>
        {rw && <Button onClick={() => { setErr(""); setForm({ ingredient: "", date: todayIso(), quantity: "", reason: "spoiled", note: "" }); }}>Chiqim qo&apos;shish</Button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <Table head={["Sana", "Masalliq", "Miqdor", "Sabab", "Izoh", ""]} empty={rows.length === 0}>
          {rows.map((s) => (
            <tr key={s.id}>
              <td>{fmtDate(s.date)}</td>
              <td className="font-medium">{s.ingredient_name}</td>
              <td className="whitespace-nowrap">{qty(s.quantity)} {UNIT_LABELS[s.unit]}</td>
              <td><Badge color={s.reason === "meal" ? "blue" : s.reason === "spoiled" ? "red" : "gray"}>{s.reason_display}</Badge></td>
              <td className="text-slate-600">{s.note}</td>
              <td className="text-right">{rw && !s.meal && <button className="text-xs text-red-600 hover:underline" onClick={() => remove(s)}>O&apos;chirish</button>}</td>
            </tr>
          ))}
        </Table>
      )}
      {form && (
        <Modal title="Chiqim" onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <Field label="Masalliq">
              <Select value={form.ingredient} onChange={(e) => setForm({ ...form, ingredient: e.target.value })} required placeholder="Tanlang"
                options={Object.fromEntries((ings.data ?? []).map((i) => [String(i.id), `${i.name} (${qty(i.stock)} ${UNIT_LABELS[i.unit]})`]))} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Miqdor"><Input type="number" step="0.001" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required /></Field>
              <Field label="Sabab"><Select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} options={{ spoiled: "Buzilgan", other: "Boshqa" }} /></Field>
              <Field label="Sana"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
            </div>
            <Field label="Izoh"><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} required={form.reason === "other"} /></Field>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
