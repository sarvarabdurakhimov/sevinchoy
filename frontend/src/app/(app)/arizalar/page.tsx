"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card, Field, Input, Loading, Modal, NoAccess, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface Req {
  id: number; child_name: string; parent_name: string; kind: "absence" | "pickup" | "other"; kind_display: string;
  date_from: string | null; date_to: string | null; reason_display: string; text: string;
  status: "new" | "accepted" | "rejected"; status_display: string; answer: string; answered_by_name: string | null; created_at: string;
}
const STATUS = { new: "Yangi", accepted: "Qabul qilindi", rejected: "Rad etildi" };
const COLOR = { new: "amber", accepted: "green", rejected: "red" } as const;

export default function RequestsPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState("new");
  const { data, error, reload } = useFetch<Req[]>(can("requests") ? `/requests/${status ? `?status=${status}` : ""}` : null);
  const [form, setForm] = useState<{ req: Req; action: "accept" | "reject"; answer: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (!can("requests")) return <NoAccess />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    try {
      await api(`/requests/${form.req.id}/${form.action}/`, { method: "POST", body: { answer: form.answer } });
      setForm(null);
      reload();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const start = (req: Req, action: "accept" | "reject") => { setErr(""); setForm({ req, action, answer: "" }); };

  return (
    <>
      <PageHeader title="Arizalar">
        <Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS} placeholder="Hammasi" className="w-auto" />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? !error && <Loading /> : data.length === 0 ? <Card className="text-center text-slate-500">Ariza yo&apos;q</Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((r) => (
            <Card key={r.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{r.child_name}</div>
                  <div className="text-xs text-slate-500">{r.parent_name} · {fmtDate(r.created_at.slice(0, 10))}</div>
                </div>
                <Badge color={COLOR[r.status]}>{r.status_display}</Badge>
              </div>
              <div className="mt-3 text-sm">
                <div>{r.kind_display}{r.reason_display && ` · ${r.reason_display}`}</div>
                {r.date_from && <div className="text-slate-500">{fmtDate(r.date_from)}{r.date_to && r.date_to !== r.date_from && ` – ${fmtDate(r.date_to)}`}</div>}
                {r.text && <p className="mt-1 whitespace-pre-wrap break-words">{r.text}</p>}
                {r.status !== "new" && <div className="mt-2 text-xs text-slate-500">{r.answered_by_name}{r.answer && `: ${r.answer}`}</div>}
              </div>
              {r.status === "new" && can("requests", "rw") && (
                <div className="mt-4 flex gap-2">
                  <Button onClick={() => start(r, "accept")}>Qabul</Button>
                  <Button variant="secondary" onClick={() => start(r, "reject")}>Rad etish</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {form && (
        <Modal title={form.action === "accept" ? "Qabul qilish" : "Rad etish"} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="space-y-4">
            {err && <Alert>{err}</Alert>}
            <Field label="Javob (ixtiyoriy)"><Input value={form.answer} maxLength={500} onChange={(e) => setForm({ ...form, answer: e.target.value })} autoFocus /></Field>
            <Button type="submit" disabled={busy}>Yuborish</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
