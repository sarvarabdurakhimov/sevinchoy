"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import type { Child } from "@/lib/types";

type FormData = Pick<Child, "first_name" | "last_name" | "birth_date" | "gender" | "parent_name" | "phone" | "address" | "joined_date" | "note" | "allergies" | "health_notes"> & { monthly_fee: string };

const EMPTY: FormData = { first_name: "", last_name: "", birth_date: "", gender: "m", parent_name: "", phone: "+998", address: "", monthly_fee: "", joined_date: "", note: "", allergies: "", health_notes: "" };

export default function ChildForm({ child }: { child?: Child }) {
  const router = useRouter();
  const [f, setF] = useState<FormData>(child ? { ...child, monthly_fee: String(child.monthly_fee) } : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError("");
    try {
      const body = { ...f, monthly_fee: Number(f.monthly_fee.replace(/\s/g, "")) };
      const saved = await api<Child>(child ? `/children/${child.id}/` : "/children/", { method: child ? "PATCH" : "POST", body });
      router.push(`/bolalar/${saved.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.data && typeof err.data === "object") {
        setErrors(Object.fromEntries(Object.entries(err.data as Record<string, string[]>).map(([k, v]) => [k, Array.isArray(v) ? v.join(" ") : String(v)])));
      }
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      {error && <Alert>{error}</Alert>}
      <Card className="grid gap-4 md:grid-cols-2">
        <Field label="Familiya" error={errors.last_name}><Input value={f.last_name} onChange={set("last_name")} required /></Field>
        <Field label="Ism" error={errors.first_name}><Input value={f.first_name} onChange={set("first_name")} required /></Field>
        <Field label="Tug'ilgan sana" error={errors.birth_date}><Input type="date" value={f.birth_date} onChange={set("birth_date")} required /></Field>
        <Field label="Jinsi" error={errors.gender}><Select value={f.gender} onChange={set("gender")} options={{ m: "O'g'il", f: "Qiz" }} /></Field>
        <Field label="Ota-ona (F.I.Sh.)" error={errors.parent_name}><Input value={f.parent_name} onChange={set("parent_name")} required /></Field>
        <Field label="Telefon" error={errors.phone}><Input value={f.phone} onChange={set("phone")} required placeholder="+998901234567" /></Field>
        <Field label="Manzil" error={errors.address} className="md:col-span-2"><Input value={f.address} onChange={set("address")} /></Field>
        <Field label="Oylik to'lov (so'm)" error={errors.monthly_fee}><Input inputMode="numeric" value={f.monthly_fee} onChange={set("monthly_fee")} required /></Field>
        <Field label="Kelgan sana" error={errors.joined_date}><Input type="date" value={f.joined_date} onChange={set("joined_date")} required /></Field>
        <Field label="Allergiya" error={errors.allergies}><Input value={f.allergies} onChange={set("allergies")} maxLength={300} placeholder="Sut, yong'oq" /></Field>
        <Field label="Sog'liq" error={errors.health_notes}><Input value={f.health_notes} onChange={set("health_notes")} /></Field>
        <Field label="Izoh" error={errors.note} className="md:col-span-2"><Textarea value={f.note} onChange={set("note")} rows={3} /></Field>
        <div className="flex gap-2 md:col-span-2">
          <Button type="submit" disabled={busy}>{busy ? "Saqlanmoqda..." : "Saqlash"}</Button>
          <Button type="button" variant="secondary" onClick={() => router.back()}>Bekor qilish</Button>
        </div>
      </Card>
    </form>
  );
}
