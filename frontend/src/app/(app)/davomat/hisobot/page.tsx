"use client";

import { useEffect, useState } from "react";
import { Alert, Card, Input, Loading, NoAccess, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { BEHAVIOR_LABELS, fmtTime, MEAL_LABELS, todayIso } from "@/lib/format";
import type { AttendanceRecord, ChildBrief } from "@/lib/types";

type MealStats = { full: number; partial: number; none: number };
interface Report {
  date: string;
  total: number;
  present_count: number;
  absent_count: number;
  unmarked_count: number;
  meals: Record<"breakfast" | "lunch" | "snack", MealStats>;
  present: { child: ChildBrief; record: AttendanceRecord }[];
  absent: { child: ChildBrief; record: AttendanceRecord }[];
  unmarked: ChildBrief[];
}

const label = <T extends Record<string, string>>(map: T, v: string) => (v ? map[v as keyof T] : "—");

export default function DailyReportPage() {
  const { can } = useAuth();
  const [today] = useState(todayIso);
  const [date, setDate] = useState(today);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!can("attendance")) return;
    api<Report>(`/attendance/report/?date=${date}`).then(setData).catch((e) => setError(e.message));
  }, [date, can]);

  if (!can("attendance")) return <NoAccess />;

  return (
    <>
      <PageHeader title="Hisobot">
        <Input type="date" value={date} max={today} onChange={(e) => { setData(null); setDate(e.target.value); }} className="w-auto" />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card><div className="text-sm text-slate-500">Jami</div><div className="text-2xl font-semibold">{data.total}</div></Card>
            <Card><div className="text-sm text-slate-500">Keldi</div><div className="text-2xl font-semibold text-emerald-600">{data.present_count}</div></Card>
            <Card><div className="text-sm text-slate-500">Kelmadi</div><div className="text-2xl font-semibold text-red-600">{data.absent_count}</div></Card>
            <Card><div className="text-sm text-slate-500">Belgilanmagan</div><div className="text-2xl font-semibold text-amber-600">{data.unmarked_count}</div></Card>
          </div>

          <Card>
            <h2 className="mb-3 font-semibold">Ovqat</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {(["breakfast", "lunch", "snack"] as const).map((m) => (
                <div key={m} className="rounded-lg bg-slate-50 p-3 text-sm">
                  <div className="mb-1 font-medium">{{ breakfast: "Nonushta", lunch: "Tushlik", snack: "Poldnik" }[m]}</div>
                  <div>To&apos;liq: {data.meals[m].full} · Qisman: {data.meals[m].partial} · Yemadi: {data.meals[m].none}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="overflow-x-auto p-0">
            <h2 className="px-5 pt-4 font-semibold">Kelganlar</h2>
            <table className="mt-2 w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr><th className="px-4 py-2">Bola</th><th className="px-4 py-2">Keldi</th><th className="px-4 py-2">Ketdi</th><th className="px-4 py-2">Nonushta</th><th className="px-4 py-2">Tushlik</th><th className="px-4 py-2">Poldnik</th><th className="px-4 py-2">Xulq</th><th className="px-4 py-2">Xulosa</th></tr>
              </thead>
              <tbody>
                {data.present.map(({ child, record: r }) => (
                  <tr key={child.id} className="border-t border-slate-100 align-top">
                    <td className="px-4 py-2 font-medium">{child.full_name}</td>
                    <td className="px-4 py-2">{fmtTime(r.arrived_at)}</td>
                    <td className="px-4 py-2">{fmtTime(r.left_at)}</td>
                    <td className="px-4 py-2">{label(MEAL_LABELS, r.breakfast)}</td>
                    <td className="px-4 py-2">{label(MEAL_LABELS, r.lunch)}</td>
                    <td className="px-4 py-2">{label(MEAL_LABELS, r.snack)}</td>
                    <td className="px-4 py-2">{label(BEHAVIOR_LABELS, r.behavior)}</td>
                    <td className="px-4 py-2 text-slate-600">{r.summary || "—"}</td>
                  </tr>
                ))}
                {data.present.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500">Yo&apos;q</td></tr>}
              </tbody>
            </table>
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <h2 className="mb-2 font-semibold">Kelmaganlar</h2>
              <ul className="space-y-1 text-sm">
                {data.absent.map(({ child, record }) => <li key={child.id}>{child.full_name}{record.note && <span className="text-slate-500"> — {record.note}</span>}</li>)}
                {data.absent.length === 0 && <li className="text-slate-500">Yo&apos;q</li>}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-2 font-semibold">Belgilanmaganlar</h2>
              <ul className="space-y-1 text-sm">
                {data.unmarked.map((c) => <li key={c.id}>{c.full_name}</li>)}
                {data.unmarked.length === 0 && <li className="text-slate-500">Yo&apos;q</li>}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
