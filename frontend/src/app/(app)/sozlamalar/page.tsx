"use client";

import { useState } from "react";
import { Alert, Button, Card, Field, Input, NoAccess, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { KgSettings } from "@/lib/types";

export default function SettingsPage() {
  const { can, settings } = useAuth();
  if (!can("settings")) return <NoAccess />;
  if (!settings) return null;
  return <SettingsForm initial={settings} />;
}

function SettingsForm({ initial }: { initial: KgSettings }) {
  const { reloadSettings } = useAuth();
  const [f, setF] = useState<KgSettings>(initial);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const set = (k: keyof KgSettings) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/settings/", { method: "PATCH", body: f });
      await reloadSettings();
      setMsg({ kind: "success", text: "Saqlandi." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    }
  };

  return (
    <>
      <PageHeader title="Sozlamalar" />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <form onSubmit={submit}>
        <Card className="max-w-2xl space-y-4">
          <Field label="Bog'cha nomi"><Input value={f.name} onChange={set("name")} required /></Field>
          <Field label="Manzil"><Input value={f.address} onChange={set("address")} /></Field>
          <Field label="Telefon"><Input value={f.phone} onChange={set("phone")} /></Field>
          <h2 className="pt-2 font-semibold">Telegram bot{f.bot_username && <span className="ml-2 font-normal text-slate-500">@{f.bot_username}</span>}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kelmaganlar xabari"><Input type="time" value={f.absent_notify_time.slice(0, 5)} onChange={set("absent_notify_time")} required /></Field>
            <Field label="Kunlik hisobot"><Input type="time" value={f.daily_report_time.slice(0, 5)} onChange={set("daily_report_time")} required /></Field>
            <Field label="To'lov muddati (kun)"><Input type="number" min={1} max={28} value={f.fee_due_day} onChange={set("fee_due_day")} required /></Field>
            <Field label="Necha kun oldin eslatish"><Input type="number" min={0} max={27} value={f.fee_reminder_days} onChange={set("fee_reminder_days")} required /></Field>
          </div>
          <Button type="submit">Saqlash</Button>
        </Card>
      </form>
    </>
  );
}
