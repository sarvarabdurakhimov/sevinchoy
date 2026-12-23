"use client";

import { IconTrash, IconUpload } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { Alert, Button, Card, Field, Input, Loading, Modal, NoAccess, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useFetch } from "@/lib/hooks";
import type { Photo } from "@/lib/types";

function when(iso: string) {
  return new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export default function AlbumPage() {
  const { can } = useAuth();
  const rw = can("album", "rw");
  const { data, error, reload } = useFetch<Photo[]>(can("album") ? "/album/" : null);
  const [upload, setUpload] = useState<{ files: File[]; caption: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [view, setView] = useState<Photo | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!can("album")) return <NoAccess />;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upload?.files.length) return;
    setBusy(true);
    let sent = 0;
    try {
      for (const file of upload.files) {
        const fd = new FormData();
        fd.append("image", file);
        fd.append("caption", upload.caption);
        const p = await api<Photo>("/album/", { method: "POST", body: fd });
        sent = p.sent_count;
      }
      setMsg({ kind: "success", text: `${upload.files.length} ta rasm yuklandi, ${sent} ta ota-onaga yuboriladi` });
      setUpload(null);
      reload();
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: Photo) => {
    if (!confirm("Rasm o'chirilsinmi?")) return;
    await api(`/album/${p.id}/`, { method: "DELETE" });
    setView(null);
    reload();
  };

  return (
    <>
      <PageHeader title="Albom">
        {rw && <Button onClick={() => { setMsg(null); fileRef.current?.click(); }}><IconUpload size={16} />Rasm yuklash</Button>}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) setUpload({ files, caption: "" });
        }} />
      </PageHeader>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {error && <Alert>{error}</Alert>}
      {!data ? <Loading /> : data.length === 0 ? <Card className="text-center text-slate-500">Rasm yo&apos;q</Card> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {data.map((p) => (
            <button key={p.id} onClick={() => setView(p)} className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.caption} loading="lazy" className="aspect-square w-full object-cover transition group-hover:scale-105" />
              <div className="p-2 text-xs">
                <div className="truncate font-medium text-slate-700">{p.caption || "—"}</div>
                <div className="text-slate-400">{when(p.created_at)}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {upload && (
        <Modal title={`${upload.files.length} ta rasm`} onClose={() => setUpload(null)}>
          <form onSubmit={send} className="space-y-4">
            <div className="grid grid-cols-4 gap-2">
              {upload.files.slice(0, 8).map((f, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={URL.createObjectURL(f)} alt="" className="aspect-square w-full rounded-lg object-cover" />
              ))}
            </div>
            <Field label="Izoh"><Input value={upload.caption} onChange={(e) => setUpload({ ...upload, caption: e.target.value })} placeholder="Sayrda" /></Field>
            <Button type="submit" disabled={busy}>{busy ? "Yuklanmoqda..." : "Yuborish"}</Button>
          </form>
        </Modal>
      )}

      {view && (
        <Modal title={view.caption || "Rasm"} onClose={() => setView(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={view.url} alt={view.caption} className="w-full rounded-lg" />
          <div className="mt-3 flex items-center justify-between text-sm text-slate-500">
            <span>{view.created_by_name} · {when(view.created_at)} · {view.sent_count} ta ota-ona</span>
            {rw && <button className="text-red-600 hover:underline" onClick={() => remove(view)}><IconTrash size={18} /></button>}
          </div>
        </Modal>
      )}
    </>
  );
}
