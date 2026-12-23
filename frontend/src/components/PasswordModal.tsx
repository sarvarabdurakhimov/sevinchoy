"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Alert, Button, Field, Input, Modal } from "./ui";

export default function PasswordModal({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ old_password: "", new_password: "", repeat: "" });
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.new_password !== f.repeat) return setMsg({ kind: "error", text: "Parollar bir xil emas" });
    try {
      await api("/auth/password/", { method: "POST", body: { old_password: f.old_password, new_password: f.new_password } });
      setMsg({ kind: "success", text: "Parol o'zgartirildi" });
      setF({ old_password: "", new_password: "", repeat: "" });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    }
  };

  return (
    <Modal title="Parolni o'zgartirish" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Field label="Joriy parol"><Input type="password" value={f.old_password} onChange={(e) => setF({ ...f, old_password: e.target.value })} required autoComplete="current-password" /></Field>
        <Field label="Yangi parol"><Input type="password" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} required minLength={6} autoComplete="new-password" /></Field>
        <Field label="Yana bir marta"><Input type="password" value={f.repeat} onChange={(e) => setF({ ...f, repeat: e.target.value })} required minLength={6} autoComplete="new-password" /></Field>
        <Button type="submit">Saqlash</Button>
      </form>
    </Modal>
  );
}
