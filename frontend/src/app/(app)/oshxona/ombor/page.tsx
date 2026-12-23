"use client";

import { useState } from "react";
import { Alert, Badge, Button, Field, Input, Loading, Modal, NoAccess, PageHeader, Select, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { qty, sum, UNIT_LABELS } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { Ingredient } from "@/lib/types";

export default function StockPage() {
  const { can } = useAuth();
  const rw = can("kitchen", "rw");
  const { data, error, reload } = useFetch<Ingredient[]>(can("kitchen") ? "/kitchen/ingredients/" : null);
  const [form, setForm] = useState<{ id?: number; name: string; unit: string; min_stock: string } | null>(null);
  const [err, setErr] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);

  if (!can("kitchen")) return <NoAccess />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    try {
      const { id, ...body } = form;
      await api(id ? `/kitchen/ingredients/${id}/` : "/kitchen/ingredients/", { method: id ? "PATCH" : "POST", body });
      setForm(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };

  const rows = (data ?? []).filter((i) => !onlyLow || i.low);
  const value = (data ?? []).reduce((a, i) => a + Math.max(Number(i.stock), 0) * i.last_price, 0);

  return (
    <>
      <PageHeader title="Ombor">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Kam qolgan</label>
        {rw && <Button onClick={() => { setErr(""); setForm({ name: "", unit: "kg", min_stock: "0" }); }}>Masalliq qo&apos;shish</Button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <p className="mb-3 text-sm text-slate-500">Qiymati: <b>{sum(Math.round(value))}</b></p>
          <Table head={["Masalliq", "Qoldiq", "Minimal", "Narx", "", ""]} empty={rows.length === 0}>
            {rows.map((i) => (
              <tr key={i.id} className={i.low ? "bg-red-50" : ""}>
                <td className="font-medium">{i.name}</td>
                <td className="whitespace-nowrap">{qty(i.stock)} {UNIT_LABELS[i.unit]}</td>
                <td className="whitespace-nowrap text-slate-500">{qty(i.min_stock)} {UNIT_LABELS[i.unit]}</td>
                <td className="whitespace-nowrap">{i.last_price ? `${sum(i.last_price)} / ${UNIT_LABELS[i.unit]}` : "—"}</td>
                <td>{i.low && <Badge color="red">Kam</Badge>}</td>
                <td className="text-right">{rw && <Button variant="ghost" onClick={() => { setErr(""); setForm({ id: i.id, name: i.name, unit: i.unit, min_stock: qty(i.min_stock) }); }}>Tahrirlash</Button>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
      {form && (
        <Modal title={form.id ? form.name : "Masalliq"} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <Field label="Nomi"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Birlik"><Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} options={UNIT_LABELS} /></Field>
              <Field label="Minimal"><Input type="number" step="0.001" min={0} value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} /></Field>
            </div>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
