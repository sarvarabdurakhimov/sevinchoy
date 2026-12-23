"use client";

import { useState } from "react";
import { Alert, Button, Field, Input, Loading, Modal, MonthInput, NoAccess, PageHeader, Stat, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, parseSum, sum, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface Income { id: number; date: string; category: string; amount: number; note: string }

export default function IncomesPage() {
  const { can } = useAuth();
  const rw = can("finance", "rw");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const { data, error, reload } = useFetch<Income[]>(can("finance") ? `/finance/incomes/?month=${month}` : null);
  const [form, setForm] = useState<{ date: string; category: string; amount: string; note: string } | null>(null);
  const [err, setErr] = useState("");

  if (!can("finance")) return <NoAccess />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    try {
      await api("/finance/incomes/", { method: "POST", body: { ...form, amount: parseSum(form.amount) } });
      setForm(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (i: Income) => {
    if (!confirm("O'chirasizmi?")) return;
    await api(`/finance/incomes/${i.id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      <PageHeader title="Kirimlar">
        <MonthInput value={month} onChange={setMonth} />
        {rw && <Button onClick={() => { setErr(""); setForm({ date: todayIso(), category: "", amount: "", note: "" }); }}>Kirim qo&apos;shish</Button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <div className="mb-4 max-w-xs"><Stat label="Jami" value={sum(data.reduce((a, b) => a + b.amount, 0))} color="text-emerald-600" /></div>
          <Table head={["Sana", "Toifa", "Summa", "Izoh", ""]} empty={data.length === 0}>
            {data.map((i) => (
              <tr key={i.id}>
                <td>{fmtDate(i.date)}</td><td>{i.category}</td><td className="whitespace-nowrap">{sum(i.amount)}</td><td className="text-slate-600">{i.note}</td>
                <td className="text-right">{rw && <button className="text-xs text-red-600 hover:underline" onClick={() => remove(i)}>O&apos;chirish</button>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
      {form && (
        <Modal title="Kirim" onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Sana"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
              <Field label="Summa"><Input inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></Field>
            </div>
            <Field label="Toifa"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required /></Field>
            <Field label="Izoh"><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
