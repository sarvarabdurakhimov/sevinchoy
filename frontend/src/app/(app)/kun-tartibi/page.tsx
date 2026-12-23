"use client";

import { IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { Alert, Button, Card, Input, Loading, NoAccess, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useFetch } from "@/lib/hooks";
import type { ScheduleItem } from "@/lib/types";

export default function SchedulePage() {
  const { can } = useAuth();
  const rw = can("schedule", "rw");
  const { data, error, reload } = useFetch<ScheduleItem[]>(can("schedule") ? "/schedule/" : null);
  const [f, setF] = useState({ start: "", end: "", title: "" });
  const [err, setErr] = useState("");

  if (!can("schedule")) return <NoAccess />;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/schedule/", { method: "POST", body: { ...f, end: f.end || null } });
      setF({ start: f.end, end: "", title: "" });
      setErr("");
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const remove = async (id: number) => {
    await api(`/schedule/${id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      <PageHeader title="Kun tartibi" />
      {(error || err) && <Alert>{error || err}</Alert>}
      {!data ? <Loading /> : (
        <Card className="max-w-2xl p-0">
          {data.length === 0 && <div className="p-4 text-center text-slate-500">Bo&apos;sh</div>}
          {data.map((i) => (
            <div key={i.id} className="flex items-center gap-4 border-b border-slate-100 px-4 py-3 last:border-0">
              <div className="w-28 shrink-0 font-mono text-sm text-emerald-700">{i.start.slice(0, 5)}{i.end && `–${i.end.slice(0, 5)}`}</div>
              <div className="flex-1">{i.title}</div>
              {rw && <button className="text-slate-400 hover:text-red-600" aria-label="O'chirish" onClick={() => remove(i.id)}><IconTrash size={18} /></button>}
            </div>
          ))}
          {rw && (
            <form onSubmit={add} className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 p-3">
              <Input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} required className="w-28" />
              <Input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} className="w-28" />
              <Input placeholder="Nomi" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required className="min-w-40 flex-1" />
              <Button type="submit">Qo&apos;shish</Button>
            </form>
          )}
        </Card>
      )}
    </>
  );
}
