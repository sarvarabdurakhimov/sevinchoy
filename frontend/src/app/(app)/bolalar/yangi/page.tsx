"use client";

import { NoAccess, PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import ChildForm from "../ChildForm";

export default function NewChildPage() {
  const { can } = useAuth();
  if (!can("children", "rw")) return <NoAccess />;
  return (
    <>
      <PageHeader title="Yangi bola" />
      <ChildForm />
    </>
  );
}
