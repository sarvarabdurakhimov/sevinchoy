"use client";

import { useState } from "react";
import { NoAccess } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import ProfitPage from "./foyda/page";
import IncomesPage from "./kirimlar/page";
import DebtorsPage from "./qarzdorlar/page";
import FeesPage from "./tolovlar/page";
import ExpensesPage from "./xarajatlar/page";

const TABS = {
  fees: { label: "To'lovlar", Page: FeesPage },
  debtors: { label: "Qarzdorlar", Page: DebtorsPage },
  incomes: { label: "Kirimlar", Page: IncomesPage },
  expenses: { label: "Xarajatlar", Page: ExpensesPage },
  profit: { label: "Foyda", Page: ProfitPage },
};

/** Boshliq uchun: barcha moliya bo'limlari bitta sahifada. */
export default function FinancePage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<keyof typeof TABS>("fees");
  if (!can("finance")) return <NoAccess />;
  const { Page } = TABS[tab];
  return (
    <>
      <div className="mb-6 flex flex-wrap gap-1 border-b border-slate-200">
        {Object.entries(TABS).map(([k, t]) => (
          <button key={k} onClick={() => setTab(k as keyof typeof TABS)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-emerald-600 text-emerald-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {t.label}
          </button>
        ))}
      </div>
      <Page />
    </>
  );
}
