"use client";

import { useState } from "react";
import { Alert, Badge, Button, Field, Input, Loading, Modal, NoAccess, PageHeader, Select, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { parseSum, sum, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { Staff, User } from "@/lib/types";

type Form = Omit<Staff, "id" | "is_active" | "username" | "salary" | "user"> & { id?: number; salary: string; user: string };

const EMPTY: Form = { full_name: "", position: "", phone: "", user: "", salary: "", salary_day: 5, daily_hours: "8", eats_at_kindergarten: true, hired_date: "", left_date: null };

export default function StaffPage() {
  const { can } = useAuth();
  const rw = can("staff", "rw");
  const [state, setState] = useState<"active" | "left">("active");
  const { data, error, reload } = useFetch<Staff[]>(can("staff") ? `/staff/?state=${state}` : null);
  const users = useFetch<User[]>(can("users") ? "/users/" : null);
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState("");

  if (!can("staff")) return <NoAccess />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setErr("");
    const { id, ...rest } = form;
    const body = { ...rest, salary: parseSum(form.salary), user: form.user ? Number(form.user) : null, left_date: form.left_date || null };
    try {
      await api(id ? `/staff/${id}/` : "/staff/", { method: id ? "PATCH" : "POST", body });
      setForm(null);
      reload();
    } catch (e) { setErr((e as Error).message); }
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) => form && setForm({ ...form, [k]: v });

  return (
    <>
      <PageHeader title="Xodimlar">
        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
          {(["active", "left"] as const).map((s) => (
            <button key={s} onClick={() => setState(s)} className={`rounded-md px-4 py-1.5 text-sm ${state === s ? "bg-emerald-600 text-white" : "text-slate-600"}`}>{s === "active" ? "Faol" : "Ketgan"}</button>
          ))}
        </div>
        {rw && <Button onClick={() => { setErr(""); setForm({ ...EMPTY, hired_date: todayIso() }); }}>Xodim qo&apos;shish</Button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <Table head={["F.I.Sh.", "Lavozim", "Telefon", "Oylik", "Kuni", "Soat", "Ovqat", ""]} empty={data.length === 0}>
          {data.map((s) => (
            <tr key={s.id}>
              <td className="font-medium">{s.full_name}</td>
              <td>{s.position}</td>
              <td className="whitespace-nowrap">{s.phone || "—"}</td>
              <td className="whitespace-nowrap">{sum(s.salary)}</td>
              <td>{s.salary_day}</td>
              <td>{Number(s.daily_hours)}</td>
              <td>{s.eats_at_kindergarten ? <Badge color="green">ha</Badge> : <Badge>yo&apos;q</Badge>}</td>
                            <td className="text-right">{rw && <Button variant="ghost" onClick={() => { setErr(""); setForm({ ...s, salary: String(s.salary), user: s.user ? String(s.user) : "" }); }}>Tahrirlash</Button>}</td>
            </tr>
          ))}
        </Table>
      )}
      {form && (
        <Modal title={form.id ? form.full_name : "Yangi xodim"} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <Field label="F.I.Sh."><Input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} required /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Lavozim"><Input value={form.position} onChange={(e) => set("position", e.target.value)} required /></Field>
              <Field label="Telefon"><Input value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
              <Field label="Oylik"><Input inputMode="numeric" value={form.salary} onChange={(e) => set("salary", e.target.value)} required /></Field>
              <Field label="Oylik kuni"><Input type="number" min={1} max={31} value={form.salary_day} onChange={(e) => set("salary_day", Number(e.target.value))} required /></Field>
              <Field label="Kunlik soat"><Input type="number" step="0.5" value={form.daily_hours} onChange={(e) => set("daily_hours", e.target.value)} required /></Field>
              <Field label="Ishga kirgan"><Input type="date" value={form.hired_date} onChange={(e) => set("hired_date", e.target.value)} required /></Field>
            </div>
            {users.data && (
              <Field label="Login">
                <Select value={form.user} onChange={(e) => set("user", e.target.value)} placeholder="— yo'q —"
                  options={Object.fromEntries(users.data.map((u) => [String(u.id), `${u.full_name} (${u.username})`]))} />
              </Field>
            )}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.eats_at_kindergarten} onChange={(e) => set("eats_at_kindergarten", e.target.checked)} /> Bog&apos;chada ovqatlanadi</label>
            {form.id && <Field label="Ketgan sana"><Input type="date" value={form.left_date ?? ""} onChange={(e) => set("left_date", e.target.value || null)} /></Field>}
            <Button type="submit">Saqlash</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
