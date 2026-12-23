"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card, Field, Input, Loading, Modal, MonthInput, NoAccess, PageHeader, Select, Stat, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, METHOD_LABELS, monthLabel, parseSum, PAY_STATUS, sum, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { Payroll } from "@/lib/types";

interface Reminder { staff: { id: number; full_name: string; position: string }; salary: number; pay_date: string; days_left: number }

export default function PayrollPage() {
  const { can } = useAuth();
  const rw = can("payroll", "rw");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const { data, error, reload } = useFetch<Payroll[]>(can("payroll") ? `/payroll/?month=${month}` : null);
  const reminders = useFetch<Reminder[]>(can("payroll") ? "/payroll-reminders/" : null);
  const [adj, setAdj] = useState<{ p: Payroll; bonus: string; penalty: string; note: string } | null>(null);
  const [pay, setPay] = useState<{ p: Payroll; kind: string; amount: string; date: string; method: string } | null>(null);
  const [view, setView] = useState<Payroll | null>(null);
  const [err, setErr] = useState("");

  if (!can("payroll")) return <NoAccess />;

  const totals = (data ?? []).reduce((a, p) => ({ total: a.total + p.total, paid: a.paid + p.advance + p.paid_salary }), { total: 0, paid: 0 });

  const submitAdj = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adj) return;
    setErr("");
    try {
      await api(`/payroll/${adj.p.id}/`, { method: "PATCH", body: { bonus: parseSum(adj.bonus), penalty: parseSum(adj.penalty), note: adj.note } });
      setAdj(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const submitPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pay) return;
    setErr("");
    try {
      await api(`/payroll/${pay.p.id}/pay/`, { method: "POST", body: { kind: pay.kind, amount: parseSum(pay.amount), date: pay.date, method: pay.method } });
      setPay(null);
      reload();
      reminders.reload();
    } catch (e) { setErr((e as Error).message); }
  };
  const cancelPayment = async (p: Payroll, id: number) => {
    if (!confirm("To'lovni bekor qilasizmi? \"Maosh\" xarajati ham o'chadi.")) return;
    const upd = await api<Payroll>(`/payroll/${p.id}/payments/${id}/`, { method: "DELETE" });
    setView(upd);
    reload();
  };

  return (
    <>
      <PageHeader title="Oyliklar"><MonthInput value={month} onChange={setMonth} /></PageHeader>

      {reminders.data && reminders.data.length > 0 && (
        <Alert kind="warning">
          <div className="font-medium">Oylik kuni:</div>
          <ul className="mt-1 list-inside list-disc">
            {reminders.data.map((r) => (
              <li key={r.staff.id}>{r.staff.full_name} — {fmtDate(r.pay_date)} ({r.days_left === 0 ? "bugun" : `${r.days_left} kun qoldi`}), {sum(r.salary)}</li>
            ))}
          </ul>
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label="Jami" value={sum(totals.total)} />
            <Stat label="To'langan" value={sum(totals.paid)} color="text-emerald-600" />
            <Stat label="Qoldiq" value={sum(totals.total - totals.paid)} color="text-red-600" />
          </div>
          <Table head={["Xodim", "Oylik", "Bonus", "Jarima", "Jami", "Avans", "To'langan", "Qoldiq", "Holat", ""]} empty={data.length === 0}>
            {data.map((p) => (
              <tr key={p.id}>
                <td className="font-medium">{p.staff_name}<div className="text-xs text-slate-400">{p.position} · {p.salary_day}-sana</div></td>
                <td className="whitespace-nowrap">{sum(p.base_salary)}</td>
                <td className="whitespace-nowrap text-emerald-700">{p.bonus ? `+${sum(p.bonus)}` : "—"}</td>
                <td className="whitespace-nowrap text-red-600">{p.penalty ? `−${sum(p.penalty)}` : "—"}</td>
                <td className="whitespace-nowrap font-medium">{sum(p.total)}</td>
                <td className="whitespace-nowrap">{sum(p.advance)}</td>
                <td className="whitespace-nowrap">{sum(p.paid_salary)}</td>
                <td className="whitespace-nowrap font-medium">{sum(p.remaining)}</td>
                <td><Badge color={PAY_STATUS[p.status].color}>{PAY_STATUS[p.status].label}</Badge></td>
                <td className="whitespace-nowrap text-right">
                  <Button variant="ghost" className="!px-2" onClick={() => setView(p)}>Tarix</Button>
                  {rw && <Button variant="ghost" className="!px-2" onClick={() => { setErr(""); setAdj({ p, bonus: String(p.bonus || ""), penalty: String(p.penalty || ""), note: p.note }); }}>±</Button>}
                  {rw && p.remaining > 0 && <Button variant="secondary" className="!py-1" onClick={() => { setErr(""); setPay({ p, kind: p.advance || p.paid_salary ? "salary" : "advance", amount: String(p.remaining), date: todayIso(), method: "cash" }); }}>To&apos;lash</Button>}
                </td>
              </tr>
            ))}
          </Table>
        </>
      )}

      {adj && (
        <Modal title={adj.p.staff_name} onClose={() => setAdj(null)}>
          <form onSubmit={submitAdj} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Bonus"><Input inputMode="numeric" value={adj.bonus} onChange={(e) => setAdj({ ...adj, bonus: e.target.value })} /></Field>
              <Field label="Jarima"><Input inputMode="numeric" value={adj.penalty} onChange={(e) => setAdj({ ...adj, penalty: e.target.value })} /></Field>
            </div>
            <Field label="Izoh"><Input value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} /></Field>
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
      {pay && (
        <Modal title={pay.p.staff_name} onClose={() => setPay(null)}>
          <form onSubmit={submitPay} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <p className="text-sm text-slate-600">Qoldiq: {sum(pay.p.remaining)}</p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Turi"><Select value={pay.kind} onChange={(e) => setPay({ ...pay, kind: e.target.value })} options={{ advance: "Avans", salary: "Oylik" }} /></Field>
              <Field label="Summa"><Input inputMode="numeric" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required /></Field>
              <Field label="Sana"><Input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} required /></Field>
              <Field label="Usul"><Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} options={METHOD_LABELS} /></Field>
            </div>
            <Button type="submit">To&apos;lash</Button>
          </form>
        </Modal>
      )}
      {view && (
        <Modal title={`${view.staff_name}: ${monthLabel(view.month)}`} onClose={() => setView(null)}>
          {view.note && <Card className="mb-3 !p-3 text-sm">Izoh: {view.note}</Card>}
          {view.payments.length === 0 ? <p className="text-sm text-slate-500">To&apos;lov yo&apos;q</p> : (
            <ul className="space-y-2 text-sm">
              {view.payments.map((x) => (
                <li key={x.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span>{fmtDate(x.date)} · {x.kind === "advance" ? "Avans" : "Oylik"} · {METHOD_LABELS[x.method]}</span>
                  <span className="flex items-center gap-3 font-medium">{sum(x.amount)}
                    {rw && <button className="text-xs font-normal text-red-600 hover:underline" onClick={() => cancelPayment(view, x.id)}>bekor</button>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}
