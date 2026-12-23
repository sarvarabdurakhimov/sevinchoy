"use client";

import { IconPencil } from "@tabler/icons-react";
import { useState } from "react";
import { Alert, Badge, Button, Field, Input, Loading, Modal, MonthInput, NoAccess, PageHeader, Select, Stat, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { FEE_METHOD_LABELS, fmtDate, METHOD_LABELS, monthLabel, parseSum, PAY_STATUS, sum, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface FeeRow {
  invoice_id: number; amount: number; paid: number; remaining: number; status: keyof typeof PAY_STATUS;
  child: { id: number; full_name: string; is_active: boolean; joined_date: string };
}
interface Payment { id: number; child: number; child_name: string; month: string; amount: number; date: string; method: string; note: string; created_by_name: string | null }

export default function FeesPage() {
  const { can } = useAuth();
  const rw = can("finance", "rw");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [filter, setFilter] = useState<"all" | "unpaid">("all");
  const fees = useFetch<{ rows: FeeRow[]; total: number; paid: number }>(can("finance") ? `/finance/fees/?month=${month}` : null);
  const payments = useFetch<Payment[]>(can("finance") ? `/finance/payments/?month=${month}` : null);
  const [pay, setPay] = useState<{ row: FeeRow; amount: string; date: string; method: string; note: string } | null>(null);
  const [edit, setEdit] = useState<{ row: FeeRow; amount: string } | null>(null);
  const [err, setErr] = useState("");

  if (!can("finance")) return <NoAccess />;

  const reload = () => { fees.reload(); payments.reload(); };

  const submitPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pay) return;
    setErr("");
    try {
      await api("/finance/payments/", { method: "POST", body: { child: pay.row.child.id, month, amount: parseSum(pay.amount), date: pay.date, method: pay.method, note: pay.note } });
      setPay(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setErr("");
    try {
      await api(`/finance/invoices/${edit.row.invoice_id}/`, { method: "PATCH", body: { amount: parseSum(edit.amount) } });
      setEdit(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };

  const removePayment = async (p: Payment) => {
    if (!confirm(`${p.child_name}: ${sum(p.amount)} to'lovni o'chirasizmi?`)) return;
    await api(`/finance/payments/${p.id}/`, { method: "DELETE" }).catch((e) => alert(e.message));
    reload();
  };

  const rows = fees.data?.rows.filter((r) => filter === "all" || r.status !== "paid") ?? [];

  return (
    <>
      <PageHeader title="To'lovlar">
        <MonthInput value={month} onChange={setMonth} />
      </PageHeader>
      {fees.error && <Alert>{fees.error}</Alert>}
      {!fees.data ? <Loading /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label="Jami" value={sum(fees.data.total)} />
            <Stat label="To'langan" value={sum(fees.data.paid)} color="text-emerald-600" />
            <Stat label="Qoldiq" value={sum(fees.data.total - fees.data.paid)} color="text-red-600" />
          </div>
          <div className="mb-3 inline-flex rounded-lg border border-slate-300 bg-white p-1">
            {(["all", "unpaid"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`rounded-md px-4 py-1.5 text-sm ${filter === f ? "bg-emerald-600 text-white" : "text-slate-600"}`}>
                {f === "all" ? "Hammasi" : "Qarzdor"}
              </button>
            ))}
          </div>
          <Table head={["Bola", "Hisob", "To'langan", "Qoldiq", "Holat", ""]} empty={rows.length === 0}>
            {rows.map((r) => (
              <tr key={r.invoice_id}>
                <td className="font-medium">{r.child.full_name}{!r.child.is_active && <span className="ml-1 text-xs text-slate-400">(ketgan)</span>}</td>
                <td className="whitespace-nowrap">
                  {sum(r.amount)}
                  {rw && <button className="ml-2 text-xs text-slate-400 hover:text-emerald-700" title="O'zgartirish" onClick={() => setEdit({ row: r, amount: String(r.amount) })}><IconPencil size={14} className="inline" /></button>}
                </td>
                <td className="whitespace-nowrap">{sum(r.paid)}</td>
                <td className="whitespace-nowrap">{sum(r.remaining)}</td>
                <td><Badge color={PAY_STATUS[r.status].color}>{PAY_STATUS[r.status].label}</Badge></td>
                <td className="text-right">
                  {rw && r.remaining > 0 && <Button variant="secondary" className="!py-1" onClick={() => { setErr(""); setPay({ row: r, amount: String(r.remaining), date: todayIso(), method: "cash", note: "" }); }}>To&apos;lov</Button>}
                </td>
              </tr>
            ))}
          </Table>

          <h2 className="mb-3 mt-8 text-lg font-semibold">Tarix</h2>
          <Table head={["Sana", "Bola", "Oy", "Summa", "Usul", "Kim", ""]} empty={payments.data?.length === 0}>
            {payments.data?.map((p) => (
              <tr key={p.id}>
                <td>{fmtDate(p.date)}</td>
                <td>{p.child_name}</td>
                <td>{monthLabel(p.month)}</td>
                <td className="whitespace-nowrap">{sum(p.amount)}</td>
                <td>{FEE_METHOD_LABELS[p.method]}</td>
                <td className="text-slate-500">{p.created_by_name}</td>
                <td className="text-right">{rw && <button className="text-xs text-red-600 hover:underline" onClick={() => removePayment(p)}>O&apos;chirish</button>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}

      {pay && (
        <Modal title={pay.row.child.full_name} onClose={() => setPay(null)}>
          <form onSubmit={submitPay} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <p className="text-sm text-slate-600">Qoldiq: {sum(pay.row.remaining)}</p>
            <Field label="Summa"><Input inputMode="numeric" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required autoFocus /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Sana"><Input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} required /></Field>
              <Field label="Usul"><Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} options={METHOD_LABELS} /></Field>
            </div>
            <Field label="Izoh"><Input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></Field>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal title={edit.row.child.full_name} onClose={() => setEdit(null)}>
          <form onSubmit={submitEdit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <Field label="Summa"><Input inputMode="numeric" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} required autoFocus /></Field>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
