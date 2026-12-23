"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Loading, NoAccess, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Child } from "@/lib/types";
import ChildForm from "../../ChildForm";

export default function EditChildPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const [child, setChild] = useState<Child | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Child>(`/children/${id}/`).then(setChild).catch((e) => setError(e.message));
  }, [id]);

  if (!can("children", "rw")) return <NoAccess />;
  if (error) return <Alert>{error}</Alert>;
  if (!child) return <Loading />;
  return (
    <>
      <PageHeader title={`Tahrirlash: ${child.full_name}`} />
      <ChildForm child={child} />
    </>
  );
}
