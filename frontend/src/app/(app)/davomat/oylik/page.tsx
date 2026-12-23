"use client";

import { IconCheck, IconX } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Alert, Card, Input, Loading, NoAccess, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { todayIso } from "@/lib/format";
import type { ChildBrief, Status } from "@/lib/types";

interface Monthly {
  month: string;
  days: number;
  rows: { child: ChildBrief; days: Record<string, Status>; present: number; absent: number }[];
}

export default function MonthlyPage() {
  const { can } = useAuth();
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [data, setData] = useState<Monthly | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!can("attendance")) return;
    api<Monthly>(`/attendance/monthly/?month=${month}`).then(setData).catch((e) => setError(e.message));
  }, [month, can]);

  if (!can("attendance")) return <NoAccess />;

  const days = data ? Array.from({ length: data.days }, (_, i) => i + 1) : [];
  const weekday = (d: number) => new Date(`${month}-${String(d).padStart(2, "0")}T00:00:00`).getDay();

  return (
    <>
      <PageHeader title="Davomat jadvali">
        <Input type="month" value={month} onChange={(e) => { if (e.target.value) { setData(null); setMonth(e.target.value); } }} className="w-auto" />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      <div className="mb-3 flex gap-4 text-xs text-slate-600">
        <span><span className="inline-block h-3 w-3 rounded bg-emerald-500 align-middle" /> keldi</span>
        <span><span className="inline-block h-3 w-3 rounded bg-red-400 align-middle" /> kelmadi</span>
        <span><span className="inline-block h-3 w-3 rounded bg-slate-200 align-middle" /> dam olish</span>
      </div>
      {!data ? <Loading /> : (
        <Card className="overflow-x-auto p-0">
          <table className="text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-3 py-2 text-left">Bola</th>
                {days.map((d) => <th key={d} className={`w-7 px-1 py-2 text-center ${[0, 6].includes(weekday(d)) ? "bg-slate-200" : ""}`}>{d}</th>)}
                <th className="px-2 py-2">Keldi</th>
                <th className="px-2 py-2">Kelmadi</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.child.id} className="border-t border-slate-100">
                  <td className="sticky left-0 bg-white px-3 py-1.5 font-medium whitespace-nowrap">{r.child.full_name}</td>
                  {days.map((d) => {
                    const s = r.days[String(d)];
                    return (
                      <td key={d} className={`px-0.5 py-1 text-center ${[0, 6].includes(weekday(d)) ? "bg-slate-100" : ""}`}>
                        {s && <span className={`inline-flex h-5 w-5 items-center justify-center rounded text-white ${s === "present" ? "bg-emerald-500" : "bg-red-400"}`}>{s === "present" ? <IconCheck size={14} stroke={3} /> : <IconX size={14} stroke={3} />}</span>}
                      </td>
                    );
                  })}
                  <td className="px-2 text-center font-medium text-emerald-700">{r.present}</td>
                  <td className="px-2 text-center font-medium text-red-600">{r.absent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
