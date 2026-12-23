"use client";

import { useState } from "react";
import { Alert, Badge, Button, Field, Input, Loading, Modal, MonthInput, NoAccess, PageHeader, Select, Stat, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, METHOD_LABELS, parseSum, sum, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface Expense { id: number; date: string; category: number; category_name: string; amount: number; method: string; note: string; source: string; source_display: string }
interface Category { id: number; name: string }

export default function ExpensesPage() {
  const { can } = useAuth();
  const rw = can("finance", "rw");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [cat, setCat] = useState("");
  const cats = useFetch<Category[]>(can("finance") ? "/finance/expense-categories/" : null);
  const { data, error, reload } = useFetch<Expense[]>(can("finance") ? `/finance/expenses/?month=${month}&category=${cat}` : null);
  const [form, setForm] = useState<{ date: string; category: string; amount: string; method: string; note: string; newCat: string } | null>(null);
  const [err, setErr] = useState("");

  if (!can("finance")) return <NoAccess />;
  const catOptions = Object.fromEntries((cats.data ?? []).map((c) => [String(c.id), c.name]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    try {
      let category = form.category;
      if (category === "new") {
        const c = await api<Category>("/finance/expense-categories/", { method: "POST", body: { name: form.newCat } });
        category = String(c.id);
        cats.reload();
      }
      await api("/finance/expenses/", { method: "POST", body: { date: form.date, category, amount: parseSum(form.amount), method: form.method, note: form.note } });
      setForm(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (x: Expense) => {
    if (!confirm(`${x.category_name}: ${sum(x.amount)} xarajatni o'chirasizmi?`)) return;
    await api(`/finance/expenses/${x.id}/`, { method: "DELETE" }).catch((e) => alert(e.message));
    reload();
  };

  return (
    <>
      <PageHeader title="Xarajatlar">
        <MonthInput value={month} onChange={setMonth} />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} options={catOptions} placeholder="Hammasi" className="w-auto" />
        {rw && <Button onClick={() => { setErr(""); setForm({ date: todayIso(), category: "", amount: "", method: "cash", note: "", newCat: "" }); }}>Xarajat qo&apos;shish</Button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <div className="mb-4 max-w-xs"><Stat label="Jami" value={sum(data.reduce((a, b) => a + b.amount, 0))} color="text-red-600" /></div>
          <Table head={["Sana", "Toifa", "Summa", "Usul", "Izoh", "Manba", ""]} empty={data.length === 0}>
            {data.map((x) => (
              <tr key={x.id}>
                <td>{fmtDate(x.date)}</td>
                <td>{x.category_name}</td>
                <td className="whitespace-nowrap">{sum(x.amount)}</td>
                <td>{METHOD_LABELS[x.method as keyof typeof METHOD_LABELS]}</td>
                <td className="text-slate-600">{x.note}</td>
                <td>{x.source === "manual" ? <Badge>Qo&apos;lda</Badge> : <Badge color="blue">{x.source_display}</Badge>}</td>
                <td className="text-right">{rw && x.source === "manual" && <button className="text-xs text-red-600 hover:underline" onClick={() => remove(x)}>O&apos;chirish</button>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
      {form && (
        <Modal title="Xarajat" onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Sana"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
              <Field label="Summa"><Input inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></Field>
            </div>
            <Field label="Toifa">
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required placeholder="Tanlang"
                options={{ ...catOptions, new: "Yangi toifa" }} />
            </Field>
            {form.category === "new" && <Field label="Toifa nomi"><Input value={form.newCat} onChange={(e) => setForm({ ...form, newCat: e.target.value })} required /></Field>}
            <Field label="Usul"><Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} options={METHOD_LABELS} /></Field>
            <Field label="Izoh"><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
