"use client";

import { useState } from "react";
import { Alert, Card, Loading, MonthInput, NoAccess, PageHeader, Stat } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { sum, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface Profit { fee_income: number; other_income: number; income: number; expenses: number; profit: number; by_category: { category: string; amount: number }[] }

export default function ProfitPage() {
  const { can } = useAuth();
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const { data, error } = useFetch<Profit>(can("finance") ? `/finance/profit/?month=${month}` : null);
  if (!can("finance")) return <NoAccess />;
  return (
    <>
      <PageHeader title="Foyda"><MonthInput value={month} onChange={setMonth} /></PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label="Kirim" value={sum(data.income)} color="text-emerald-600"  />
            <Stat label="Xarajat" value={sum(data.expenses)} color="text-red-600" />
            <Stat label="Foyda" value={sum(data.profit)} color={data.profit >= 0 ? "text-emerald-700" : "text-red-700"} />
          </div>
          <Card className="max-w-2xl">
            <h2 className="mb-3 font-semibold">Xarajatlar</h2>
            {data.by_category.length === 0 && <p className="text-sm text-slate-500">Xarajat yo&apos;q</p>}
            <div className="space-y-3">
              {data.by_category.map((c) => (
                <div key={c.category}>
                  <div className="mb-1 flex justify-between text-sm"><span>{c.category}</span><span className="font-medium">{sum(c.amount)}</span></div>
                  <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-red-400" style={{ width: `${(c.amount / data.expenses) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </>
  );
}
