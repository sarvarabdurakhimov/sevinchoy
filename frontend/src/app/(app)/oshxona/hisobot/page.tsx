"use client";

import { useState } from "react";
import { Alert, Card, Loading, MonthInput, NoAccess, PageHeader, Stat, Table } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fmtDate, qty, sum, todayIso } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface DayRow { date: string; total: number; children: number; per_child: number }
interface MonthReport { days: DayRow[]; total: number; spoiled: { date: string; name: string; unit: string; quantity: string; reason: string; note: string }[] }

export default function KitchenReportPage() {
  const { can } = useAuth();
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const { data, error } = useFetch<MonthReport>(can("kitchen") ? `/kitchen/report/?month=${month}` : null);
  if (!can("kitchen")) return <NoAccess />;

  const withKids = data?.days.filter((d) => d.children) ?? [];
  const avg = withKids.length ? Math.round(withKids.reduce((a, d) => a + d.per_child, 0) / withKids.length) : 0;

  return (
    <>
      <PageHeader title="Oshxona hisoboti"><MonthInput value={month} onChange={setMonth} /></PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label="Sarf" value={sum(data.total)} />
            <Stat label="Kunlar" value={data.days.length} />
            <Stat label="1 bolaga (kun)" value={sum(avg)} color="text-sky-700" />
          </div>
                    <Table head={["Sana", "Sarf", "Bolalar", "1 bolaga"]} empty={data.days.length === 0}>
            {data.days.map((d) => (
              <tr key={d.date}>
                <td>{fmtDate(d.date)}</td><td>{sum(d.total)}</td><td>{d.children}</td><td className="font-medium">{d.children ? sum(d.per_child) : "—"}</td>
              </tr>
            ))}
          </Table>
          {data.spoiled.length > 0 && (
            <Card className="mt-6">
              <h2 className="mb-2 font-semibold">Buzilgan</h2>
              <ul className="space-y-1 text-sm">
                {data.spoiled.map((s, i) => <li key={i}>{fmtDate(s.date)} — {s.name} {qty(s.quantity)} {s.unit} ({s.reason}{s.note ? `: ${s.note}` : ""})</li>)}
              </ul>
            </Card>
          )}
        </>
      )}
    </>
  );
}
