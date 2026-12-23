"use client";

import Link from "next/link";
import { Alert, Loading, NoAccess, PageHeader, Stat, Table } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { monthLabel, sum } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

interface Debtor { child: { id: number; full_name: string; phone: string; parent_name: string; is_active: boolean }; debt: number; months: number; oldest_month: string | null }

export default function DebtorsPage() {
  const { can } = useAuth();
  const { data, error } = useFetch<{ rows: Debtor[]; total: number }>(can("finance") ? "/finance/debtors/" : null);
  if (!can("finance")) return <NoAccess />;
  return (
    <>
      <PageHeader title="Qarzdorlar" />
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Stat label="Jami qarz" value={sum(data.total)} color="text-red-600" />
            <Stat label="Soni" value={data.rows.length} />
          </div>
          <Table head={["Bola", "Ota-ona", "Telefon", "Qarz", "Oy", "Qachondan"]} empty={data.rows.length === 0}>
            {data.rows.map((r) => (
              <tr key={r.child.id}>
                <td><Link href={`/bolalar/${r.child.id}`} className="font-medium text-emerald-700 hover:underline">{r.child.full_name}</Link>{!r.child.is_active && <span className="ml-1 text-xs text-slate-400">(ketgan)</span>}</td>
                <td>{r.child.parent_name}</td>
                <td className="whitespace-nowrap">{r.child.phone}</td>
                <td className="whitespace-nowrap font-medium text-red-600">{sum(r.debt)}</td>
                <td>{r.months}</td>
                <td>{r.oldest_month ? monthLabel(r.oldest_month) : "—"}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </>
  );
}
