"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

/** GET so'rov. url o'zgarsa qayta yuklaydi; reload() — joyida yangilash. */
export function useFetch<T>(url: string | null) {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string }>({ url: null, data: null, error: "" });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!url) return;
    let off = false;
    api<T>(url)
      .then((data) => !off && setState({ url, data, error: "" }))
      .catch((e: Error) => !off && setState({ url, data: null, error: e.message }));
    return () => { off = true; };
  }, [url, tick]);

  const fresh = state.url === url;
  return { data: fresh ? state.data : null, error: fresh ? state.error : "", reload: () => setTick((t) => t + 1) };
}
