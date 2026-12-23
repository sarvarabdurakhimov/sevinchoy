"use client";

import { useState } from "react";
import Columns from "@/components/Columns";
import { Alert, Card, Loading, NoAccess, PageHeader, Select, Table } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { monthLabel, sum } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface Stats {
  months: { month: string; income: number; expenses: number; profit: number; children: number; attendance: number | null }[];
  expense_categories: { name: string; amount: number }[];
}
const BLUE = "#257de0";
const ORANGE = "#f47230";
const SHORT = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const compact = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} mln` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)} ming` : String(n));

export default function StatsPage() {
  const { can } = useAuth();
  const [n, setN] = useState("6");
  const { data, error } = useFetch<Stats>(can("stats") ? `/stats/?months=${n}` : null);
  if (!can("stats")) return <NoAccess />;

  const m = data?.months ?? [];
  const labels = m.map((x) => SHORT[Number(x.month.slice(5)) - 1]);
  const catMax = Math.max(1, ...(data?.expense_categories ?? []).map((c) => c.amount));

  return (
    <>
      <PageHeader title="Statistika">
        <Select value={n} onChange={(e) => setN(e.target.value)} options={{ "3": "3 oy", "6": "6 oy", "12": "12 oy" }} className="w-auto" />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? !error && <Loading /> : (
        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 font-semibold">Kirim va xarajat, so&apos;m</h2>
            <Columns title="Kirim va xarajat" labels={labels} format={sum} tick={compact}
              series={[{ name: "Kirim", color: BLUE, values: m.map((x) => x.income) }, { name: "Xarajat", color: ORANGE, values: m.map((x) => x.expenses) }]} />
          </Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold">Davomat, %</h2>
              <Columns title="Davomat" labels={labels} max={100} format={(v) => `${v}%`} tick={(v) => `${v}%`} series={[{ name: "Davomat", color: BLUE, values: m.map((x) => x.attendance) }]} />
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold">Shu oy xarajatlari</h2>
              {data.expense_categories.length === 0 && <p className="text-sm text-slate-500">—</p>}
              <div className="space-y-3">
                {data.expense_categories.map((c) => (
                  <div key={c.name}>
                    <div className="mb-1 flex justify-between text-sm"><span>{c.name}</span><span className="whitespace-nowrap">{sum(c.amount)}</span></div>
                    <div className="h-2 rounded-r" style={{ width: `${Math.max(1, (c.amount / catMax) * 100)}%`, background: BLUE }} />
                  </div>
                ))}
              </div>
            </Card>
          </div>
          <Table head={["Oy", "Kirim", "Xarajat", "Foyda", "Davomat", "Bolalar"]}>
            {[...m].reverse().map((x) => (
              <tr key={x.month}>
                <td className="whitespace-nowrap">{monthLabel(x.month)}</td>
                <td className="whitespace-nowrap">{sum(x.income)}</td>
                <td className="whitespace-nowrap">{sum(x.expenses)}</td>
                <td className={`whitespace-nowrap ${x.profit < 0 ? "text-red-600" : ""}`}>{sum(x.profit)}</td>
                <td>{x.attendance === null ? "—" : `${x.attendance}%`}</td>
                <td>{x.children}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}
    </>
  );
}
