"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Field, Input, LinkButton, Loading, Modal, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ageText, fmtDate, sum, todayIso } from "@/lib/format";
import type { Child } from "@/lib/types";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="col-span-2 text-slate-800">{children}</dd>
    </div>
  );
}

export default function ChildCardPage() {
  const { id } = useParams<{ id: string }>();
  const { can, settings } = useAuth();
  const editable = can("children", "rw");
  const [child, setChild] = useState<Child | null>(null);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [leaveDate, setLeaveDate] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Child>(`/children/${id}/`).then(setChild).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const leave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/children/${id}/leave/`, { method: "POST", body: { left_date: leaveDate, left_reason: leaveReason } });
      setLeaving(false);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    if (!confirm("Yangi kod yaratilsa, barcha ulangan ota-onalar uziladi. Davom etasizmi?")) return;
    try {
      await api(`/children/${id}/telegram-code/`, { method: "POST" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!child) return error ? <Alert>{error}</Alert> : <Loading />;

  return (
    <>
      <PageHeader title={child.full_name}>
        {child.is_active ? <Badge color="green">Faol</Badge> : <Badge color="gray">Ketgan</Badge>}
        {editable && child.is_active && (
          <>
            <LinkButton href={`/bolalar/${id}/tahrirlash`} variant="secondary">Tahrirlash</LinkButton>
            <Button variant="danger" onClick={() => { setLeaveDate(todayIso()); setLeaving(true); }}>Chiqarish</Button>
          </>
        )}
      </PageHeader>
      {error && <Alert>{error}</Alert>}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">Ma&apos;lumot</h2>
          <dl>
            <Row label="Tug'ilgan sana">{fmtDate(child.birth_date)} ({ageText(child.birth_date)})</Row>
            <Row label="Jinsi">{child.gender_display}</Row>
            <Row label="Ota-ona">{child.parent_name}</Row>
            <Row label="Telefon">{child.phone}</Row>
            <Row label="Manzil">{child.address || "—"}</Row>
            <Row label="Oylik to'lov">{sum(child.monthly_fee)}</Row>
            <Row label="Kelgan sana">{fmtDate(child.joined_date)}</Row>
            {!child.is_active && (
              <>
                <Row label="Ketgan sana">{fmtDate(child.left_date)}</Row>
                <Row label="Ketish sababi">{child.left_reason}</Row>
              </>
            )}
            <Row label="Allergiya">{child.allergies ? <span className="font-medium text-red-600">{child.allergies}</span> : "—"}</Row>
            <Row label="Sog'liq">{child.health_notes || "—"}</Row>
            <Row label="Izoh">{child.note || "—"}</Row>
          </dl>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Telegram</h2>
          {child.telegram_code && child.is_active && (
            <div className="mb-4">
              <div className="text-sm text-slate-500">Kod</div>
              <div className="my-2 rounded-lg bg-slate-100 px-4 py-3 text-center font-mono text-2xl tracking-widest">{child.telegram_code}</div>
              {settings?.bot_username && (
                <a href={`https://t.me/${settings.bot_username}`} target="_blank" rel="noreferrer" className="mb-3 block text-center text-sm text-sky-700 hover:underline">@{settings.bot_username}</a>
              )}
              {editable && <Button variant="secondary" onClick={regenerate} className="w-full">Yangilash</Button>}
            </div>
          )}
          <div className="text-sm font-medium text-slate-700">Ota-onalar</div>
          {child.parent_links?.length ? (
            <ul className="mt-2 space-y-2 text-sm">
              {child.parent_links.map((p) => (
                <li key={p.id} className="rounded-lg bg-slate-50 px-3 py-2">
                  <div>{p.name || "—"} {p.phone}</div>
                  <div className="text-xs text-slate-500">{fmtDate(p.linked_at)}</div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-500">—</p>}
        </Card>
      </div>

      {leaving && (
        <Modal title="Bolani chiqarish" onClose={() => setLeaving(false)}>
          <form onSubmit={leave} className="space-y-4">
            <Field label="Ketgan sana"><Input type="date" value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} required /></Field>
            <Field label="Ketish sababi"><Input value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} required /></Field>
            <div className="flex gap-2">
              <Button type="submit" variant="danger" disabled={busy}>Chiqarish</Button>
              <Button type="button" variant="secondary" onClick={() => setLeaving(false)}>Bekor qilish</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
