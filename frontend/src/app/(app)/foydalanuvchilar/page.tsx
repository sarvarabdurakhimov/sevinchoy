"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Field, Input, Loading, Modal, NoAccess, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/format";
import type { Role, User } from "@/lib/types";

interface Form { id?: number; username: string; password: string; first_name: string; last_name: string; phone: string; role: Role; is_active: boolean }
const EMPTY: Form = { username: "", password: "", first_name: "", last_name: "", phone: "", role: "teacher", is_active: true };

export default function UsersPage() {
  const { can, user: me } = useAuth();
  const [users, setUsers] = useState<User[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const load = useCallback(() => api<User[]>("/users/").then(setUsers).catch((e) => setError(e.message)), []);
  useEffect(() => { if (can("users")) load(); }, [load, can]);

  if (!can("users")) return <NoAccess />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError("");
    const { id, password, ...rest } = form;
    const body = password ? { ...rest, password } : rest;
    try {
      await api(id ? `/users/${id}/` : "/users/", { method: id ? "PATCH" : "POST", body });
      setForm(null);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const remove = async (u: User) => {
    if (!confirm(`${u.full_name} (${u.username}) loginini o'chirasizmi?`)) return;
    try {
      await api(`/users/${u.id}/`, { method: "DELETE" });
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    form && setForm({ ...form, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  return (
    <>
      <PageHeader title="Foydalanuvchilar">
        <Button onClick={() => { setFormError(""); setForm(EMPTY); }}>Yangi login</Button>
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!users ? <Loading /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr><th className="px-4 py-3">F.I.</th><th className="px-4 py-3">Login</th><th className="px-4 py-3">Rol</th><th className="px-4 py-3">Telefon</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3"></th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{u.full_name}</td>
                  <td className="px-4 py-3 font-mono">{u.username}</td>
                  <td className="px-4 py-3">{u.role_display}</td>
                  <td className="px-4 py-3">{u.phone || "—"}</td>
                  <td className="px-4 py-3 space-x-1">
                    {u.is_active ? <Badge color="green">Faol</Badge> : <Badge color="gray">Faol emas</Badge>}
                    {u.locked && <Badge color="red">Bloklangan</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button variant="ghost" onClick={() => { setFormError(""); setForm({ ...u, password: "" }); }}>Tahrirlash</Button>
                    {u.id !== me?.id && <Button variant="ghost" className="text-red-600" onClick={() => remove(u)}>O&apos;chirish</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {form && (
        <Modal title={form.id ? "Loginni tahrirlash" : "Yangi login"} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {formError && <Alert>{formError}</Alert>}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Ism"><Input value={form.first_name} onChange={set("first_name")} required /></Field>
              <Field label="Familiya"><Input value={form.last_name} onChange={set("last_name")} required /></Field>
            </div>
            <Field label="Login"><Input value={form.username} onChange={set("username")} required /></Field>
            <Field label={form.id ? "Yangi parol (o'zgartirmaslik uchun bo'sh qoldiring)" : "Parol (kamida 6 belgi)"}>
              <Input type="password" value={form.password} onChange={set("password")} minLength={6} required={!form.id} autoComplete="new-password" />
            </Field>
            <Field label="Telefon"><Input value={form.phone} onChange={set("phone")} /></Field>
            <Field label="Rol"><Select value={form.role} onChange={set("role")} options={ROLE_LABELS} disabled={form.id === me?.id} /></Field>
            {form.id !== me?.id && (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={set("is_active")} /> Faol</label>
            )}
            <div className="flex gap-2">
              <Button type="submit">Saqlash</Button>
              <Button type="button" variant="secondary" onClick={() => setForm(null)}>Bekor qilish</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
