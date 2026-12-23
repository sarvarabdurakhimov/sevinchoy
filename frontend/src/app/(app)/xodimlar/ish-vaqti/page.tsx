"use client";

import { useState } from "react";
import { Alert, Button, Input, Loading, MonthInput, NoAccess, PageHeader, Select, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

const STATUS = { present: "Keldi", absent: "Kelmadi", sick: "Kasal", leave: "Ta'til" };
type St = keyof typeof STATUS;
interface Log { status: St; arrived_at: string | null; left_at: string | null; hours: string }
interface DayRow { staff: { id: number; full_name: string; position: string; daily_hours: string }; log: Log | null }
interface MonthRow { staff: { id: number; full_name: string; position: string }; days: Record<string, { status: St; hours: number }>; present: number; hours: number }

export default function WorkTimePage() {
  const { can } = useAuth();
  const rw = can("staff", "rw");
  const [tab, setTab] = useState<"day" | "month">("day");
  const [today] = useState(todayIso);
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const day = useFetch<{ rows: DayRow[] }>(can("staff") && tab === "day" ? `/staff-worklog/day/?date=${date}` : null);
  const mon = useFetch<{ days: number; rows: MonthRow[] }>(can("staff") && tab === "month" ? `/staff-worklog/monthly/?month=${month}` : null);
  const [drafts, setDrafts] = useState<Record<number, Log>>({});
  const [msg, setMsg] = useState("");

  if (!can("staff")) return <NoAccess />;

  const cur = (r: DayRow) => drafts[r.staff.id] ?? r.log;
  const upd = (r: DayRow, p: Partial<Log>) => setDrafts({ ...drafts, [r.staff.id]: { ...(cur(r) ?? { status: "present", arrived_at: null, left_at: null, hours: "0" }), ...p } });

  const save = async () => {
    const items = Object.entries(drafts).map(([id, l]) => ({ staff: Number(id), status: l.status, arrived_at: l.arrived_at || null, left_at: l.left_at || null }));
    try {
      await api("/staff-worklog/bulk/", { method: "POST", body: { date, items } });
      setDrafts({});
      setMsg("Saqlandi.");
      day.reload();
    } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <>
      <PageHeader title="Ish vaqti">
        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
          {(["day", "month"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-md px-4 py-1.5 text-sm ${tab === t ? "bg-emerald-600 text-white" : "text-slate-600"}`}>{t === "day" ? "Kun" : "Oy"}</button>
          ))}
        </div>
        {tab === "day"
          ? <Input type="date" value={date} max={today} onChange={(e) => { setDrafts({}); setDate(e.target.value); }} className="w-auto" />
          : <MonthInput value={month} onChange={setMonth} />}
      </PageHeader>
      {msg && <Alert kind={msg === "Saqlandi." ? "success" : "error"}>{msg}</Alert>}

      {tab === "day" && (!day.data ? <Loading /> : (
        <>
          <Table head={["Xodim", "Holat", "Keldi", "Ketdi", "Soat"]} empty={day.data.rows.length === 0}>
            {day.data.rows.map((r) => {
              const l = cur(r);
              const off = !rw || l?.status !== "present";
              return (
                <tr key={r.staff.id} className={drafts[r.staff.id] ? "bg-amber-50" : ""}>
                  <td className="font-medium">{r.staff.full_name}<div className="text-xs text-slate-400">{r.staff.position}</div></td>
                  <td><Select value={l?.status ?? ""} disabled={!rw} onChange={(e) => upd(r, { status: e.target.value as St })} options={STATUS} placeholder="—" className="w-32" /></td>
                  <td><Input type="time" value={l?.arrived_at?.slice(0, 5) ?? ""} disabled={off} onChange={(e) => upd(r, { arrived_at: e.target.value })} className="w-28" /></td>
                  <td><Input type="time" value={l?.left_at?.slice(0, 5) ?? ""} disabled={off} onChange={(e) => upd(r, { left_at: e.target.value })} className="w-28" /></td>
                  <td>{r.log && !drafts[r.staff.id] ? `${Number(r.log.hours)} / ${Number(r.staff.daily_hours)}` : "—"}</td>
                </tr>
              );
            })}
          </Table>
          {rw && Object.keys(drafts).length > 0 && (
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDrafts({})}>Bekor qilish</Button>
              <Button onClick={save}>Saqlash ({Object.keys(drafts).length})</Button>
            </div>
          )}
        </>
      ))}

      {tab === "month" && (!mon.data ? <Loading /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-3 py-2 text-left">Xodim</th>
                {Array.from({ length: mon.data.days }, (_, i) => <th key={i} className="w-8 px-1 py-2">{i + 1}</th>)}
                <th className="px-2">Kun</th><th className="px-2">Soat</th>
              </tr>
            </thead>
            <tbody>
              {mon.data.rows.map((r) => (
                <tr key={r.staff.id} className="border-t border-slate-100">
                  <td className="sticky left-0 bg-white px-3 py-1.5 font-medium whitespace-nowrap">{r.staff.full_name}</td>
                  {Array.from({ length: mon.data!.days }, (_, i) => {
                    const d = r.days[String(i + 1)];
                    const c = !d ? "" : d.status === "present" ? "bg-emerald-100 text-emerald-800" : d.status === "absent" ? "bg-red-100 text-red-700" : "bg-sky-100 text-sky-700";
                    return <td key={i} className={`px-0.5 py-1 text-center ${c}`}>{d ? (d.status === "present" ? d.hours || "+" : STATUS[d.status][0]) : ""}</td>;
                  })}
                  <td className="px-2 text-center font-medium">{r.present}</td>
                  <td className="px-2 text-center font-medium">{r.hours}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}
