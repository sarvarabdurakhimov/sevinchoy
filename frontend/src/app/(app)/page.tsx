"use client";

import Link from "next/link";
import { Alert, Badge, Card, Loading, PageHeader, Stat } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fmtDate, MEAL_TIME_LABELS, qty, sum, UNIT_LABELS } from "@/lib/format";
import { useFetch } from "@/lib/hooks";
import type { MealTime } from "@/lib/types";

interface Dashboard {
  date: string;
  children?: { total: number; present: number; absent: number; unmarked: number };
  staff_today?: { total: number; present: number };
  finance?: { income: number; expenses: number; profit: number; debt_total: number; debtors_count: number;
    top_debtors: { child: { id: number; full_name: string }; debt: number; months: number }[] };
  salary_reminders?: { staff: { id: number; full_name: string }; salary: number; pay_date: string; days_left: number }[];
  kitchen?: { allergies: { child: string; allergies: string }[]; staff_eating: number; low_stock: { id: number; name: string; unit: keyof typeof UNIT_LABELS; stock: string; min_stock: string }[]; cooked: number[] };
  menu?: { meal_time: MealTime; dish: number; dish_name: string }[];
}

function Ratio({ label, value, total, href }: { label: string; value: number; total: number; href: string }) {
  const p = total ? Math.round((value / total) * 100) : 0;
  return (
    <Link href={href} className="block">
      <Card className="h-full hover:border-emerald-300">
        <div className="text-sm text-slate-500">{label}</div>
        <div className="mt-1 text-2xl font-semibold">{value}<span className="text-base font-normal text-slate-400"> / {total}</span></div>
        <div className="mt-3 flex items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${p >= 60 ? "bg-emerald-500" : p >= 30 ? "bg-amber-500" : "bg-red-500"}`} style={{ width: `${p}%` }} />
          </div>
          <span className="text-xs text-slate-500">{p}%</span>
        </div>
      </Card>
    </Link>
  );
}

const L = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="block h-full">{children}</Link>;

function AttendanceBlock({ c, link }: { c: NonNullable<Dashboard["children"]>; link: string }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Bolalar" value={c.total} />
      <L href={link}><Stat label="Keldi" value={c.present} color="text-emerald-600" /></L>
      <L href={link}><Stat label="Kelmadi" value={c.absent} color="text-red-600" /></L>
      <L href={link}><Stat label="Belgilanmagan" value={c.unmarked} color="text-amber-600" /></L>
    </div>
  );
}

function MenuBlock({ menu, cooked }: { menu: NonNullable<Dashboard["menu"]>; cooked?: number[] }) {
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Menyu</h2><Link href="/menyu" className="text-sm text-emerald-700 hover:underline">Haftalik</Link></div>
      {menu.length === 0 ? <p className="text-sm text-slate-500">—</p> : (
        <ul className="space-y-2 text-sm">
          {menu.map((m) => (
            <li key={`${m.meal_time}-${m.dish}`} className="flex items-center justify-between">
              <span><span className="text-slate-400">{MEAL_TIME_LABELS[m.meal_time]}:</span> {m.dish_name}</span>
              {cooked && (cooked.includes(m.dish) ? <Badge color="green">tayyor</Badge> : <Badge color="amber">kutilmoqda</Badge>)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RemindersBlock({ r }: { r: NonNullable<Dashboard["salary_reminders"]> }) {
  if (!r.length) return null;
  return (
    <Alert kind="warning">
      <div className="mb-1 font-medium"><Link href="/oyliklar" className="underline">Oylik kuni</Link></div>
      <ul className="list-inside list-disc">
        {r.map((x) => <li key={x.staff.id}>{x.staff.full_name}: {fmtDate(x.pay_date)} ({x.days_left === 0 ? "bugun" : `${x.days_left} kun qoldi`}), {sum(x.salary)}</li>)}
      </ul>
    </Alert>
  );
}

function FinanceBlock({ f, single }: { f: NonNullable<Dashboard["finance"]>; single?: boolean }) {
  const to = (path: string) => (single ? "/moliya" : path);
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <L href={to("/moliya/foyda")}><Stat label="Kirim" value={sum(f.income)} color="text-emerald-600" /></L>
        <L href={to("/moliya/xarajatlar")}><Stat label="Xarajat" value={sum(f.expenses)} color="text-red-600" /></L>
        <L href={to("/moliya/foyda")}><Stat label="Foyda" value={sum(f.profit)} color={f.profit >= 0 ? "text-emerald-700" : "text-red-700"} /></L>
        <L href={to("/moliya/qarzdorlar")}><Stat label="Qarz" value={sum(f.debt_total)} color="text-amber-600" sub={`${f.debtors_count} ta`} /></L>
      </div>
      {f.top_debtors.length > 0 && (
        <Card>
          <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Qarzdorlar</h2><Link href={to("/moliya/qarzdorlar")} className="text-sm text-emerald-700 hover:underline">Hammasi</Link></div>
          <ul className="space-y-1 text-sm">
            {f.top_debtors.map((d) => <li key={d.child.id} className="flex justify-between"><span>{d.child.full_name} <span className="text-slate-400">({d.months} oy)</span></span><span className="font-medium text-red-600">{sum(d.debt)}</span></li>)}
          </ul>
        </Card>
      )}
    </>
  );
}

function LowStockBlock({ k }: { k: NonNullable<Dashboard["kitchen"]> }) {
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Kam qolgan</h2><Link href="/oshxona/ombor" className="text-sm text-emerald-700 hover:underline">Ombor</Link></div>
      {k.low_stock.length === 0 ? <p className="text-sm text-slate-500">—</p> : (
        <ul className="space-y-1 text-sm">
          {k.low_stock.map((i) => <li key={i.id} className="flex justify-between"><span>{i.name}</span><span className="text-red-600">{qty(i.stock)} {UNIT_LABELS[i.unit]} <span className="text-slate-400">(min {qty(i.min_stock)})</span></span></li>)}
        </ul>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, error } = useFetch<Dashboard>("/dashboard/");
  if (error) return <Alert>{error}</Alert>;
  if (!data || !user) return <Loading />;
  const role = user.role;

  return (
    <>
      <PageHeader title={user.first_name || user.username}>
        <span className="text-sm text-slate-500">{fmtDate(data.date)}</span>
      </PageHeader>
      <div className="space-y-6">
        {role === "teacher" && data.children && (
          <>
            {data.children.unmarked > 0 && <Alert kind="warning"><Link href="/davomat" className="underline">{data.children.unmarked} ta bola belgilanmagan</Link></Alert>}
            <AttendanceBlock c={data.children} link="/davomat" />
            <div className="grid gap-6 lg:grid-cols-2">
              {data.menu && <MenuBlock menu={data.menu} />}
            </div>
          </>
        )}

        {role === "cook" && data.children && data.kitchen && (
          <>
            {data.kitchen.allergies.length > 0 && <Alert kind="warning"><b>Allergiya:</b> {data.kitchen.allergies.map((a) => `${a.child} — ${a.allergies}`).join("; ")}</Alert>}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Stat label="Bolalar" value={data.children.present} color="text-emerald-600" />
              <Stat label="Xodimlar" value={data.kitchen.staff_eating} />
              <L href="/oshxona"><Stat label="Porsiya" value={data.children.present + data.kitchen.staff_eating} color="text-sky-700" /></L>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              {data.menu && <MenuBlock menu={data.menu} cooked={data.kitchen.cooked} />}
              <LowStockBlock k={data.kitchen} />
            </div>
          </>
        )}

        {role === "accountant" && (
          <>
            {data.salary_reminders && <RemindersBlock r={data.salary_reminders} />}
            {data.finance && <FinanceBlock f={data.finance} />}
            {data.children && <div className="max-w-xs"><Stat label="Bolalar" value={data.children.total} /></div>}
          </>
        )}

        {role === "director" && data.children && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Ratio label="Bolalar" value={data.children.present} total={data.children.total} href="/davomat/hisobot" />
            {data.staff_today && <Ratio label="Xodimlar" value={data.staff_today.present} total={data.staff_today.total} href="/xodimlar/ish-vaqti" />}
          </div>
        )}
        {role === "director" && data.finance && <FinanceBlock f={data.finance} single />}
      </div>
    </>
  );
}
