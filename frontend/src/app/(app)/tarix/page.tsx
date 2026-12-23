"use client";

import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { useState } from "react";
import { Alert, Badge, Button, Input, Loading, NoAccess, PageHeader, Select, Table } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useFetch } from "@/lib/hooks";

interface Row { id: number; created_at: string; user: string; role: string; action: string; action_display: string; description: string }
interface Data { rows: Row[]; total: number; page: number; pages: number; actions: Record<string, string> }

const COLORS: Record<string, "red" | "green" | "blue" | "amber" | "gray"> = {
  fee_payment: "green", payroll_payment: "green", stock_in: "blue", expense: "amber", child_leave: "gray",
};

function fmt(iso: string) {
  return new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export default function AuditPage() {
  const { can } = useAuth();
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ action, from, to, q, page: String(page) }).toString();
  const { data, error } = useFetch<Data>(can("audit") ? `/audit/?${qs}` : null);

  if (!can("audit")) return <NoAccess />;
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { setPage(1); fn(v); };

  return (
    <>
      <PageHeader title="Tarix">
        <Select value={action} onChange={(e) => reset(setAction)(e.target.value)} options={data?.actions ?? {}} placeholder="Hammasi" className="w-auto" />
        <Input type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} className="w-auto" title="dan" />
        <Input type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} className="w-auto" title="gacha" />
        <Input placeholder="Qidirish" value={q} onChange={(e) => reset(setQ)(e.target.value)} className="w-40" />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : (
        <>
          <Table head={["Qachon", "Kim", "Amal", "Nima"]} empty={data.rows.length === 0}>
            {data.rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-slate-500">{fmt(r.created_at)}</td>
                <td className="whitespace-nowrap">{r.user}<div className="text-xs text-slate-400">{r.role}</div></td>
                <td><Badge color={r.action.endsWith("delete") ? "red" : COLORS[r.action] ?? "gray"}>{r.action_display}</Badge></td>
                <td>{r.description}</td>
              </tr>
            ))}
          </Table>
          {data.pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-sm">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}><IconChevronLeft size={16} /></Button>
              <span>{data.page} / {data.pages}</span>
              <Button variant="secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}><IconChevronRight size={16} /></Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
