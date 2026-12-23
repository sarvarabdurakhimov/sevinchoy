"use client";

import {
  IconAlertCircle, IconCalendarCheck, IconChecks, IconChevronLeft, IconChevronRight, IconCircleCheck, IconCircleHalf,
  IconCircleX, IconClock, IconHome, IconMapPin, IconPhone, IconPhoto, IconToolsKitchen2, IconWallet, IconX,
} from "@tabler/icons-react";
import Script from "next/script";
import { useEffect, useState } from "react";

/* ---------- Telegram WebApp ---------- */
interface TgWebApp {
  initData: string;
  ready: () => void;
  expand: () => void;
  openLink?: (url: string) => void;
  HapticFeedback?: { selectionChanged: () => void };
}
declare global { interface Window { Telegram?: { WebApp: TgWebApp } } }

/* ---------- Ma'lumot turlari ---------- */
type Meal = "" | "full" | "partial" | "none";
interface Home {
  children: { id: number; full_name: string; first_name: string }[];
  kindergarten: { name: string; phone: string; address: string };
  menu: { meal_time: "breakfast" | "lunch" | "snack"; dishes: string[] }[];
  schedule: { start: string; end: string | null; title: string }[];
  date: string;
}
interface ChildData {
  child: { id: number; full_name: string; monthly_fee: number };
  photos: { id: number; url: string; caption: string; created_at: string }[];
  today: null | {
    status: "present" | "absent"; arrived_at: string | null; left_at: string | null;
    meals: Record<"breakfast" | "lunch" | "snack", Meal>; behavior: "" | "good" | "normal" | "bad"; activities: string; summary: string; absence_reason: string;
  };
  month: { month: string; days_in_month: number; first_weekday: number; days: Record<string, "present" | "absent">; present: number; absent: number };
  payments: { debt: number; fee_due_day: number; invoices: { month: string; amount: number; paid: number }[]; recent: { date: string; amount: number }[] };
}

const MEAL_TIME = { breakfast: "Nonushta", lunch: "Tushlik", snack: "Poldnik" } as const;
const BEHAVIOR = { good: "Yaxshi", normal: "O'rtacha", bad: "Yomon" } as const;
const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
const WEEK = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

const sum = (n: number) => `${n.toLocaleString("ru-RU").replace(/,/g, " ")} so'm`;
const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const shiftMonth = (ym: string, n: number) => {
  const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const dmy = (iso: string) => iso.slice(0, 10).split("-").reverse().join(".");

async function tgFetch<T>(path: string, initData: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "X-Telegram-Init-Data": initData };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(`/api${path}`, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || Object.values(data).flat().join(" ") || "Xatolik");
  return data as T;
}

/* ---------- Ko'rinish uchun bo'laklar ---------- */
const card = "rounded-2xl bg-[var(--tg-theme-bg-color,#fff)] p-4 shadow-sm";
const hint = "text-[var(--tg-theme-hint-color,#64748b)]";

function MealIcon({ v }: { v: Meal }) {
  if (v === "full") return <IconCircleCheck size={20} className="text-emerald-500" />;
  if (v === "partial") return <IconCircleHalf size={20} className="text-amber-500" />;
  if (v === "none") return <IconCircleX size={20} className="text-red-500" />;
  return <span className={hint}>—</span>;
}

function TodayTab({ d }: { d: ChildData }) {
  const t = d.today;
  if (!t) return <div className={`${card} text-center ${hint}`}>Bugun hali belgilanmagan</div>;
  if (t.status === "absent")
    return <div className={`${card} flex items-center gap-3`}><IconCircleX size={32} className="text-red-500" /><div><div className="text-lg font-semibold">Bugun kelmadi</div>{t.absence_reason && <div className={`text-sm ${hint}`}>{t.absence_reason}</div>}</div></div>;
  return (
    <div className="space-y-3">
      <div className={`${card} flex items-center gap-3`}>
        <IconCircleCheck size={32} className="text-emerald-500" />
        <div>
          <div className="text-lg font-semibold">Bog&apos;chada</div>
          <div className={`text-sm ${hint}`}>Keldi {t.arrived_at ?? "—"}{t.left_at && ` · Ketdi ${t.left_at}`}</div>
        </div>
      </div>
      <div className={`${card} space-y-2`}>
        {(Object.keys(MEAL_TIME) as (keyof typeof MEAL_TIME)[]).map((k) => (
          <div key={k} className="flex items-center justify-between"><span>{MEAL_TIME[k]}</span><MealIcon v={t.meals[k]} /></div>
        ))}
        {t.behavior && <div className="flex items-center justify-between border-t border-black/5 pt-2"><span>Xulq</span><span className="font-medium">{BEHAVIOR[t.behavior]}</span></div>}
      </div>
      {(t.activities || t.summary) && (
        <div className={`${card} space-y-2 text-sm`}>
          {t.activities && <div><div className={hint}>Mashg&apos;ulotlar</div>{t.activities}</div>}
          {t.summary && <div><div className={hint}>Xulosa</div>{t.summary}</div>}
        </div>
      )}
    </div>
  );
}

function AttendanceTab({ d, onMonth }: { d: ChildData; onMonth: (m: string) => void }) {
  const m = d.month;
  const cells = [...Array(m.first_weekday).fill(null), ...Array.from({ length: m.days_in_month }, (_, i) => i + 1)];
  return (
    <div className="space-y-3">
      <div className={card}>
        <div className="mb-3 flex items-center justify-between">
          <button onClick={() => onMonth(shiftMonth(m.month, -1))} className="rounded-full p-1.5 active:bg-black/5" aria-label="Oldingi oy"><IconChevronLeft size={20} /></button>
          <div className="font-semibold">{monthName(m.month)}</div>
          <button onClick={() => onMonth(shiftMonth(m.month, 1))} className="rounded-full p-1.5 active:bg-black/5" aria-label="Keyingi oy"><IconChevronRight size={20} /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm">
          {WEEK.map((w) => <div key={w} className={`py-1 text-xs ${hint}`}>{w}</div>)}
          {cells.map((day, i) => {
            const s = day ? m.days[String(day)] : undefined;
            const cls = s === "present" ? "bg-emerald-500 text-white" : s === "absent" ? "bg-red-400 text-white" : "";
            return <div key={i} className={`flex aspect-square items-center justify-center rounded-lg ${cls}`}>{day ?? ""}</div>;
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className={card}><div className={`text-sm ${hint}`}>Keldi</div><div className="text-2xl font-semibold text-emerald-600">{m.present}</div></div>
        <div className={card}><div className={`text-sm ${hint}`}>Kelmadi</div><div className="text-2xl font-semibold text-red-500">{m.absent}</div></div>
      </div>
    </div>
  );
}

interface ParentReq { id: number; child: number; kind_display: string; reason_display: string; date_from: string | null; date_to: string | null; text: string; status: "new" | "accepted" | "rejected"; status_display: string; answer: string }

const field = "mt-1 w-full rounded-lg border border-black/10 bg-transparent px-3 py-2 text-base";
const primary = "w-full rounded-xl bg-[var(--tg-theme-button-color,#10b981)] py-3 font-medium text-[var(--tg-theme-button-text-color,#fff)] disabled:opacity-60";

function RequestsBlock({ childId, today, initData }: { childId: number; today: string; initData: string }) {
  const empty = { kind: "absence", date_from: today, date_to: today, reason: "sick", text: "" };
  const [list, setList] = useState<ParentReq[]>([]);
  const [f, setF] = useState<typeof empty | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tgFetch<ParentReq[]>("/parent/requests/", initData).then(setList).catch(() => {});
  }, [initData]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f) return;
    setBusy(true);
    setErr("");
    try {
      const body = f.kind === "absence" ? { ...f, child: childId } : { child: childId, kind: f.kind, text: f.text };
      const r = await tgFetch<ParentReq>("/parent/requests/", initData, body);
      setList((l) => [r, ...l]);
      setF(null);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const mine = list.filter((r) => r.child === childId).slice(0, 5);
  return (
    <div className="mt-3 space-y-3">
      {!f ? <button className={primary} onClick={() => { setErr(""); setF(empty); }}>Ariza yuborish</button> : (
        <form onSubmit={send} className={`${card} space-y-3 text-sm`}>
          {err && <div className="text-red-500">{err}</div>}
          <label className="block">Turi
            <select className={field} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              <option value="absence">Kelmaydi</option><option value="pickup">Boshqa odam olib ketadi</option><option value="other">Boshqa</option>
            </select>
          </label>
          {f.kind === "absence" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label>Dan<input type="date" className={field} min={today} value={f.date_from} required onChange={(e) => setF({ ...f, date_from: e.target.value, date_to: f.date_to < e.target.value ? e.target.value : f.date_to })} /></label>
                <label>Gacha<input type="date" className={field} min={f.date_from} value={f.date_to} required onChange={(e) => setF({ ...f, date_to: e.target.value })} /></label>
              </div>
              <label className="block">Sabab
                <select className={field} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}><option value="sick">Kasal</option><option value="excused">Boshqa sabab</option></select>
              </label>
            </>
          )}
          <label className="block">Izoh<textarea className={field} rows={2} required={f.kind !== "absence"} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></label>
          <button type="submit" disabled={busy} className={primary}>Yuborish</button>
          <button type="button" className={`w-full py-1 ${hint}`} onClick={() => setF(null)}>Bekor qilish</button>
        </form>
      )}
      {mine.length > 0 && (
        <div className={`${card} space-y-3 text-sm`}>
          {mine.map((r) => (
            <div key={r.id}>
              <div className="flex justify-between gap-2"><span>{r.kind_display}{r.date_from && ` · ${dmy(r.date_from)}`}{r.date_to && r.date_to !== r.date_from && ` – ${dmy(r.date_to)}`}</span>
                <span className={`shrink-0 ${r.status === "accepted" ? "text-emerald-600" : r.status === "rejected" ? "text-red-500" : hint}`}>{r.status_display}</span></div>
              {r.answer && <div className={hint}>{r.answer}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface PayLinks { enabled: boolean; amount: number; payme: string | null; click: string | null }

function PayButtons({ childId, initData }: { childId: number; initData: string }) {
  const [p, setP] = useState<PayLinks | null>(null);
  useEffect(() => {
    let off = false;
    tgFetch<PayLinks>(`/parent/pay/${childId}/`, initData).then((r) => !off && setP(r)).catch(() => {});
    return () => { off = true; };
  }, [childId, initData]);
  if (!p?.enabled) return null; // kalitlar kiritilmagan — tugma ko'rinmaydi
  const open = (url: string) => { const tg = window.Telegram?.WebApp; if (tg?.openLink) tg.openLink(url); else window.open(url, "_blank"); };
  return (
    <div className="space-y-2">
      {p.payme && <button className={primary} onClick={() => open(p.payme!)}>Payme · {sum(p.amount)}</button>}
      {p.click && <button className={primary} onClick={() => open(p.click!)}>Click · {sum(p.amount)}</button>}
    </div>
  );
}

function PaymentsTab({ d, initData }: { d: ChildData; initData: string }) {
  const p = d.payments;
  return (
    <div className="space-y-3">
      <div className={card}>
        <div className={`text-sm ${hint}`}>Qarz</div>
        <div className={`text-3xl font-semibold ${p.debt ? "text-red-500" : "text-emerald-600"}`}>{p.debt ? sum(p.debt) : "Yo'q"}</div>
        <div className={`mt-1 text-sm ${hint}`}>Oylik: {sum(d.child.monthly_fee)} · har oy {p.fee_due_day}-sanagacha</div>
      </div>
      <PayButtons childId={d.child.id} initData={initData} />
      <div className={`${card} space-y-2`}>
        {p.invoices.map((i) => {
          const ok = i.paid >= i.amount;
          return (
            <div key={i.month} className="flex items-center justify-between">
              <span>{monthName(i.month)}</span>
              <span className={`flex items-center gap-1 text-sm ${ok ? "text-emerald-600" : i.paid ? "text-amber-600" : "text-red-500"}`}>
                {ok ? <IconChecks size={16} /> : <IconAlertCircle size={16} />}{ok ? "To'langan" : sum(i.amount - i.paid)}
              </span>
            </div>
          );
        })}
      </div>
      {p.recent.length > 0 && (
        <div className={`${card} space-y-1 text-sm`}>
          <div className={`mb-1 ${hint}`}>Oxirgi to&apos;lovlar</div>
          {p.recent.map((r, i) => <div key={i} className="flex justify-between"><span>{dmy(r.date)}</span><span>{sum(r.amount)}</span></div>)}
        </div>
      )}
    </div>
  );
}

function AlbumTab({ d }: { d: ChildData }) {
  const [open, setOpen] = useState<ChildData["photos"][number] | null>(null);
  if (!d.photos.length) return <div className={`${card} text-center ${hint}`}>Hali rasm yo&apos;q</div>;
  return (
    <>
      <div className="grid grid-cols-3 gap-1.5">
        {d.photos.map((p) => (
          <button key={p.id} onClick={() => setOpen(p)} className="overflow-hidden rounded-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.caption} loading="lazy" className="aspect-square w-full object-cover" />
          </button>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-3" onClick={() => setOpen(null)}>
          <button className="absolute right-3 top-3 rounded-full p-2 text-white" aria-label="Yopish"><IconX size={26} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open.url} alt={open.caption} className="max-h-[80dvh] max-w-full rounded-lg" />
          {open.caption && <div className="mt-3 text-center text-white">{open.caption}</div>}
          <div className="mt-1 text-xs text-white/60">{dmy(open.created_at)}</div>
        </div>
      )}
    </>
  );
}

function MenuTab({ home }: { home: Home }) {
  const k = home.kindergarten;
  return (
    <div className="space-y-3">
      <div className={`${card} space-y-2`}>
        {home.menu.length === 0 ? <div className={`text-center ${hint}`}>Bugun menyu yo&apos;q</div> : home.menu.map((m) => (
          <div key={m.meal_time}><div className={`text-sm ${hint}`}>{MEAL_TIME[m.meal_time]}</div><div className="font-medium">{m.dishes.join(", ")}</div></div>
        ))}
      </div>
      {home.schedule.length > 0 && (
        <div className={`${card} space-y-1.5`}>
          <div className={`mb-1 flex items-center gap-1.5 text-sm ${hint}`}><IconClock size={16} />Kun tartibi</div>
          {home.schedule.map((s, i) => (
            <div key={i} className="flex gap-3 text-sm">
              <span className="w-24 shrink-0 font-mono text-[var(--tg-theme-link-color,#2563eb)]">{s.start}{s.end && `–${s.end}`}</span>
              <span>{s.title}</span>
            </div>
          ))}
        </div>
      )}
      <div className={`${card} space-y-2`}>
        <div className="font-semibold">{k.name}</div>
        {k.phone && <a href={`tel:${k.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 text-[var(--tg-theme-link-color,#2563eb)]"><IconPhone size={18} />{k.phone}</a>}
        {k.address && <div className={`flex items-center gap-2 text-sm ${hint}`}><IconMapPin size={18} />{k.address}</div>}
      </div>
    </div>
  );
}

/* ---------- Sahifa ---------- */
const TABS = [
  { key: "today", label: "Bugun", Icon: IconHome },
  { key: "attendance", label: "Davomat", Icon: IconCalendarCheck },
  { key: "payments", label: "To'lov", Icon: IconWallet },
  { key: "album", label: "Albom", Icon: IconPhoto },
  { key: "menu", label: "Menyu", Icon: IconToolsKitchen2 },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function MiniApp() {
  const [initData, setInitData] = useState<string | null>(null);
  const [home, setHome] = useState<Home | null>(null);
  const [childId, setChildId] = useState<number | null>(null);
  const [month, setMonth] = useState("");
  const [data, setData] = useState<ChildData | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [error, setError] = useState("");

  const onTelegramReady = () => {
    const tg = window.Telegram?.WebApp;
    tg?.ready();
    tg?.expand();
    setInitData(tg?.initData ?? "");
  };

  useEffect(() => {
    if (!initData) return;
    tgFetch<Home>("/parent/", initData)
      .then((h) => { setHome(h); setChildId(h.children[0]?.id ?? null); })
      .catch((e) => setError(e.message));
  }, [initData]);

  useEffect(() => {
    if (!initData || !childId) return;
    tgFetch<ChildData>(`/parent/child/${childId}/${month ? `?month=${month}` : ""}`, initData)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [initData, childId, month]);

  const select = (t: Tab) => { window.Telegram?.WebApp.HapticFeedback?.selectionChanged(); setTab(t); };

  let body: React.ReactNode;
  if (initData === "") body = <div className={`${card} text-center`}>Bu sahifa Telegram bot ichida ochiladi.</div>;
  else if (error) body = <div className={`${card} text-center text-red-500`}>{error}</div>;
  else if (!home) body = <div className={`py-16 text-center ${hint}`}>...</div>;
  else if (home.children.length === 0) body = <div className={`${card} text-center`}>Avval botda bolani ulang: /start</div>;
  else if (tab === "menu") body = <MenuTab home={home} />;
  else if (!data || data.child.id !== childId) body = <div className={`py-16 text-center ${hint}`}>...</div>;
  else if (tab === "today") body = <><TodayTab d={data} /><RequestsBlock key={data.child.id} childId={data.child.id} today={home.date} initData={initData!} /></>;
  else if (tab === "attendance") body = <AttendanceTab d={data} onMonth={setMonth} />;
  else if (tab === "album") body = <AlbumTab d={data} />;
  else body = <PaymentsTab d={data} initData={initData!} />;

  return (
    <div className="min-h-dvh bg-[var(--tg-theme-secondary-bg-color,#f1f5f9)] text-[var(--tg-theme-text-color,#0f172a)]">
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onReady={onTelegramReady} onError={() => setInitData("")} />
      <div className="mx-auto max-w-md px-4 pb-24 pt-4">
        {home && home.children.length > 1 && (
          <div className="mb-3 flex gap-2 overflow-x-auto">
            {home.children.map((c) => (
              <button key={c.id} onClick={() => { setChildId(c.id); setMonth(""); }}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${c.id === childId ? "bg-[var(--tg-theme-button-color,#10b981)] text-[var(--tg-theme-button-text-color,#fff)]" : "bg-[var(--tg-theme-bg-color,#fff)]"}`}>
                {c.first_name}
              </button>
            ))}
          </div>
        )}
        {home && home.children.length === 1 && (
          <div className="mb-3 text-lg font-semibold">{home.children[0].full_name}</div>
        )}
        {body}
      </div>
      {home && home.children.length > 0 && (
        <nav className="fixed inset-x-0 bottom-0 border-t border-black/5 bg-[var(--tg-theme-bg-color,#fff)] pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto grid max-w-md grid-cols-5">
            {TABS.map(({ key, label, Icon }) => (
              <button key={key} onClick={() => select(key)}
                className={`flex flex-col items-center gap-0.5 py-2 text-xs ${tab === key ? "text-[var(--tg-theme-button-color,#10b981)]" : hint}`}>
                <Icon size={22} stroke={tab === key ? 2.2 : 1.6} />{label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
