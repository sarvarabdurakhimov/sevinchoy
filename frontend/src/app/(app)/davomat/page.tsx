"use client";

import { IconChecks, IconPointFilled, IconRefresh } from "@tabler/icons-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card, Input, Loading, NoAccess, PageHeader, Select, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ABSENCE_LABELS, BEHAVIOR_LABELS, MEAL_LABELS, todayIso } from "@/lib/format";
import type { AttendanceRecord, ChildBrief, Status } from "@/lib/types";

interface Row {
  child: ChildBrief;
  record: AttendanceRecord | null;
  request: { id: number; reason: "sick" | "excused"; reason_display: string; text: string } | null;
}
interface SaveResult { saved: AttendanceRecord[]; conflicts: AttendanceRecord[]; errors: { child: number; detail: string }[] }

const blank = (child: number, status: Status): AttendanceRecord => ({
  child, status, arrived_at: null, left_at: null, breakfast: "", lunch: "", snack: "", behavior: "", activities: "", summary: "", note: "", absence_reason: "",
});

function nowTime() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" }).format(new Date());
}

export default function AttendancePage() {
  const { can } = useAuth();
  const editable = can("attendance", "rw");
  const [today] = useState(todayIso);
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [drafts, setDrafts] = useState<Record<number, AttendanceRecord>>({});
  const [open, setOpen] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ kind: "error" | "success" | "warning"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!can("attendance")) return;
    let cancelled = false;
    api<{ rows: Row[] }>(`/attendance/day/?date=${date}`)
      .then((res) => { if (!cancelled) { setRows(res.rows); setDrafts({}); } })
      .catch((e) => !cancelled && setMsg({ kind: "error", text: (e as Error).message }));
    return () => { cancelled = true; };
  }, [date, can, reloadKey]);

  const load = () => { setRows(null); setReloadKey((k) => k + 1); };

  const dirtyCount = Object.keys(drafts).length;

  // Saqlanmagan o'zgarishlar bo'lsa sahifadan chiqishda ogohlantirish
  useEffect(() => {
    if (!dirtyCount) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirtyCount]);

  const current = (r: Row) => drafts[r.child.id] ?? r.record;

  const update = (r: Row, patch: Partial<AttendanceRecord>) => {
    const base = current(r) ?? blank(r.child.id, "present");
    const next = { ...base, ...patch, child: r.child.id, version: r.record?.version ?? null };
    setDrafts((d) => ({ ...d, [r.child.id]: next }));
  };

  const setStatus = (r: Row, status: Status) => {
    const base = current(r);
    if (status === "present") update(r, { status, absence_reason: "", arrived_at: base?.arrived_at || (date === today ? nowTime() : null) });
    else update(r, { status, absence_reason: base?.absence_reason || r.request?.reason || "", arrived_at: null, left_at: null, breakfast: "", lunch: "", snack: "", behavior: "" });
  };

  const markAllUnmarkedPresent = () => {
    // Kelmaslik arizasi borlar "keldi" bo'lib qolmaydi
    rows?.filter((r) => !current(r)).forEach((r) => setStatus(r, r.request ? "absent" : "present"));
  };

  const save = async () => {
    if (!rows) return;
    const wrong = Object.values(drafts).filter((d) => d.arrived_at && d.left_at && d.left_at.slice(0, 5) < d.arrived_at.slice(0, 5));
    if (wrong.length) {
      const names = wrong.map((d) => rows.find((r) => r.child.id === d.child)?.child.full_name).join(", ");
      setMsg({ kind: "error", text: `Ketgan vaqt kelgan vaqtdan oldin: ${names}` });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const items = Object.values(drafts).map((d) => ({
        child: d.child, version: d.version ?? null, status: d.status, arrived_at: d.arrived_at || null, left_at: d.left_at || null,
        breakfast: d.breakfast, lunch: d.lunch, snack: d.snack, behavior: d.behavior, activities: d.activities, summary: d.summary, note: d.note, absence_reason: d.absence_reason ?? "",
      }));
      const res = await api<SaveResult>("/attendance/bulk/", { method: "POST", body: { date, items } });
      const byChild = new Map<number, AttendanceRecord>();
      [...res.saved, ...res.conflicts].forEach((a) => byChild.set(a.child, a));
      setRows(rows.map((r) => (byChild.has(r.child.id) ? { ...r, record: byChild.get(r.child.id)! } : r)));
      // Saqlanganlar va to'qnashganlar qoralamadan olib tashlanadi (to'qnashganda bazadagi ma'lumot ko'rsatiladi)
      setDrafts((d) => {
        const n = { ...d };
        byChild.forEach((_, id) => delete n[id]);
        return n;
      });
      if (res.conflicts.length) {
        const names = res.conflicts.map((c) => rows.find((r) => r.child.id === c.child)?.child.full_name).join(", ");
        setMsg({ kind: "warning", text: `${res.saved.length} ta saqlandi. Quyidagi bolalarni boshqa xodim siz bilan bir vaqtda o'zgartirgan, ularning ma'lumoti yangilandi — kerak bo'lsa qayta kiriting: ${names}` });
      } else if (res.errors.length) {
        setMsg({ kind: "error", text: res.errors.map((e) => e.detail).join("; ") });
      } else {
        setMsg({ kind: "success", text: `${res.saved.length} ta bola saqlandi.` });
      }
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, unmarked: 0 };
    rows?.forEach((r) => {
      const s = (drafts[r.child.id] ?? r.record)?.status;
      if (s) c[s]++; else c.unmarked++;
    });
    return c;
  }, [rows, drafts]);

  if (!can("attendance")) return <NoAccess />;

  const mealSelect = (r: Row, field: "breakfast" | "lunch" | "snack", disabled: boolean) => (
    <Select value={current(r)?.[field] ?? ""} disabled={disabled} onChange={(e) => update(r, { [field]: e.target.value as AttendanceRecord[typeof field] })}
      options={MEAL_LABELS} placeholder="—" className="min-w-28" />
  );

  return (
    <>
      <PageHeader title="Davomat">
        <Input type="date" value={date} max={today} onChange={(e) => {
          if (dirtyCount && !confirm("Saqlanmagan o'zgarishlar yo'qoladi. Davom etasizmi?")) return;
          setRows(null);
          setDate(e.target.value);
        }} className="w-auto" />
        <Button variant="secondary" onClick={() => { if (!dirtyCount || confirm("Saqlanmagan o'zgarishlar yo'qoladi. Yangilaysizmi?")) load(); }}><IconRefresh size={16} />Yangilash</Button>
      </PageHeader>

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Badge color="green">Keldi: {counts.present}</Badge>
        <Badge color="red">Kelmadi: {counts.absent}</Badge>
        <Badge color="amber">Belgilanmagan: {counts.unmarked}</Badge>
        {editable && counts.unmarked > 0 && <Button variant="ghost" onClick={markAllUnmarkedPresent}><IconChecks size={16} />Hammasi keldi</Button>}
      </div>

      {rows && (
        <div className="space-y-3 md:hidden">
          {rows.map((r) => {
            const rec = current(r);
            const off = !editable || rec?.status !== "present";
            return (
              <Card key={r.child.id} className={`!p-4 ${drafts[r.child.id] ? "!border-amber-300 !bg-amber-50" : ""}`}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="font-medium">{r.child.full_name}{r.child.allergies && <div className="text-xs font-normal text-red-600">Allergiya: {r.child.allergies}</div>}{r.request && <div className="text-xs font-normal text-sky-700" title={r.request.text}>Ariza: {r.request.reason_display}</div>}</div>
                  <div className="inline-flex overflow-hidden rounded-lg border border-slate-300">
                    {(["present", "absent"] as const).map((s) => (
                      <button key={s} disabled={!editable} onClick={() => setStatus(r, s)}
                        className={`px-4 py-2 text-sm font-medium ${rec?.status === s ? (s === "present" ? "bg-emerald-600 text-white" : "bg-red-600 text-white") : "bg-white text-slate-600"}`}>
                        {s === "present" ? "Keldi" : "Kelmadi"}
                      </button>
                    ))}
                  </div>
                </div>
                {rec?.status === "absent" && (
                  <Select value={rec.absence_reason ?? ""} disabled={!editable} placeholder="Sabab" options={ABSENCE_LABELS}
                    onChange={(e) => update(r, { absence_reason: e.target.value as AttendanceRecord["absence_reason"] })} />
                )}
                {rec?.status === "present" && (
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                    <label>Keldi<Input type="time" value={rec.arrived_at?.slice(0, 5) ?? ""} disabled={off} onChange={(e) => update(r, { arrived_at: e.target.value || null })} /></label>
                    <label>Ketdi<Input type="time" value={rec.left_at?.slice(0, 5) ?? ""} disabled={off} onChange={(e) => update(r, { left_at: e.target.value || null })} /></label>
                    <label>Nonushta{mealSelect(r, "breakfast", off)}</label>
                    <label>Tushlik{mealSelect(r, "lunch", off)}</label>
                    <label>Poldnik{mealSelect(r, "snack", off)}</label>
                    <label>Xulq<Select value={rec.behavior} disabled={off} onChange={(e) => update(r, { behavior: e.target.value as AttendanceRecord["behavior"] })} options={BEHAVIOR_LABELS} placeholder="—" /></label>
                    <label className="col-span-2">Xulosa<Textarea value={rec.summary} disabled={!editable} onChange={(e) => update(r, { summary: e.target.value })} /></label>
                    <label className="col-span-2">Ichki izoh<Textarea value={rec.note} disabled={!editable} onChange={(e) => update(r, { note: e.target.value })} /></label>
                  </div>
                )}
                {r.record?.marked_by_name && <div className="mt-2 text-xs text-slate-400">{r.record.marked_by_name}</div>}
              </Card>
            );
          })}
        </div>
      )}

      {!rows ? <Loading /> : (
        <Card className="hidden overflow-x-auto p-0 md:block">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-3 py-3">Bola</th>
                <th className="px-3 py-3">Holat</th>
                <th className="px-3 py-3">Keldi</th>
                <th className="px-3 py-3">Ketdi</th>
                <th className="px-3 py-3">Nonushta</th>
                <th className="px-3 py-3">Tushlik</th>
                <th className="px-3 py-3">Poldnik</th>
                <th className="px-3 py-3">Xulq</th>
                <th className="px-3 py-3">Kim</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const rec = current(r);
                const dirty = !!drafts[r.child.id];
                const notPresent = !editable || rec?.status !== "present";
                return (
                  <Fragment key={r.child.id}>
                    <tr className={`border-t border-slate-100 ${dirty ? "bg-amber-50" : ""}`}>
                      <td className="px-3 py-2 font-medium whitespace-nowrap">{r.child.full_name}{dirty && <IconPointFilled size={14} className="ml-1 inline text-amber-500" aria-label="Saqlanmagan" />}{r.child.allergies && <div className="text-xs font-normal text-red-600">Allergiya: {r.child.allergies}</div>}{r.request && <div className="text-xs font-normal text-sky-700" title={r.request.text}>Ariza: {r.request.reason_display}</div>}</td>
                      <td className="px-3 py-2">
                        <div className="inline-flex overflow-hidden rounded-lg border border-slate-300">
                          {(["present", "absent"] as const).map((s) => (
                            <button key={s} disabled={!editable} onClick={() => setStatus(r, s)}
                              className={`px-3 py-1.5 text-xs font-medium ${rec?.status === s ? (s === "present" ? "bg-emerald-600 text-white" : "bg-red-600 text-white") : "bg-white text-slate-600 hover:bg-slate-50"}`}>
                              {s === "present" ? "Keldi" : "Kelmadi"}
                            </button>
                          ))}
                        </div>
                        {rec?.status === "absent" && (
                          <Select value={rec.absence_reason ?? ""} disabled={!editable} placeholder="Sabab" options={ABSENCE_LABELS} className="mt-1 !py-1 text-xs"
                            onChange={(e) => update(r, { absence_reason: e.target.value as AttendanceRecord["absence_reason"] })} />
                        )}
                      </td>
                      <td className="px-3 py-2"><Input type="time" value={rec?.arrived_at?.slice(0, 5) ?? ""} disabled={notPresent} onChange={(e) => update(r, { arrived_at: e.target.value || null })} className="w-28" /></td>
                      <td className="px-3 py-2"><Input type="time" value={rec?.left_at?.slice(0, 5) ?? ""} disabled={notPresent} onChange={(e) => update(r, { left_at: e.target.value || null })} className="w-28" /></td>
                      <td className="px-3 py-2">{mealSelect(r, "breakfast", notPresent)}</td>
                      <td className="px-3 py-2">{mealSelect(r, "lunch", notPresent)}</td>
                      <td className="px-3 py-2">{mealSelect(r, "snack", notPresent)}</td>
                      <td className="px-3 py-2">
                        <Select value={rec?.behavior ?? ""} disabled={notPresent} onChange={(e) => update(r, { behavior: e.target.value as AttendanceRecord["behavior"] })} options={BEHAVIOR_LABELS} placeholder="—" className="min-w-24" />
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500 whitespace-nowrap">
                        {r.record?.marked_by_name ?? "—"}
                        {r.record?.source === "camera" && <Badge color="blue">kamera</Badge>}
                      </td>
                      <td className="px-3 py-2">
                        <button className="text-xs text-emerald-700 hover:underline whitespace-nowrap" onClick={() => setOpen(open === r.child.id ? null : r.child.id)}>
                          {open === r.child.id ? "Yopish" : "Izoh"}
                        </button>
                      </td>
                    </tr>
                    {open === r.child.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={10} className="px-3 py-3">
                          {!rec ? <p className="text-slate-500">Avval holatni tanlang</p> : (
                            <div className="grid gap-3 md:grid-cols-3">
                              <label className="text-xs text-slate-600">Mashg&apos;ulotlar
                                <Textarea value={rec.activities} disabled={!editable} onChange={(e) => update(r, { activities: e.target.value })} />
                              </label>
                              <label className="text-xs text-slate-600">Xulosa
                                <Textarea value={rec.summary} disabled={!editable} onChange={(e) => update(r, { summary: e.target.value })} />
                              </label>
                              <label className="text-xs text-slate-600">Ichki izoh
                                <Textarea value={rec.note} disabled={!editable} onChange={(e) => update(r, { note: e.target.value })} />
                              </label>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-500">Bu kunda ro&apos;yxatda bola yo&apos;q</td></tr>}
            </tbody>
          </table>
        </Card>
      )}

      {editable && dirtyCount > 0 && (
        <div className="sticky bottom-2 mt-4 flex items-center justify-end gap-2 rounded-xl border border-amber-200 bg-white p-3 shadow-lg">
          <span className="mr-auto text-sm text-slate-600">{dirtyCount} ta</span>
          <Button variant="secondary" onClick={() => setDrafts({})}>Bekor qilish</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saqlanmoqda..." : "Saqlash"}</Button>
        </div>
      )}
    </>
  );
}
