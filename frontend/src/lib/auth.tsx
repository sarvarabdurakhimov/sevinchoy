"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, tokenStore } from "./api";
import type { KgSettings, Me, Module } from "./types";

interface AuthCtx {
  user: Me | null;
  settings: KgSettings | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (module: Module, level?: "r" | "rw") => boolean;
  reloadSettings: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [settings, setSettings] = useState<KgSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const reloadSettings = useCallback(async () => {
    setSettings(await api<KgSettings>("/settings/"));
  }, []);

  useEffect(() => {
    (async () => {
      if (!tokenStore.get()) return;
      const [me, s] = await Promise.all([api<Me>("/auth/me/"), api<KgSettings>("/settings/")]);
      setUser(me);
      setSettings(s);
    })()
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const res = await api<{ token: string; user: Me }>("/auth/login/", { method: "POST", body: { username, password } });
    tokenStore.set(res.token);
    setUser(res.user);
    await reloadSettings();
  };

  const logout = async () => {
    await api("/auth/logout/", { method: "POST" }).catch(() => {});
    tokenStore.clear();
    setUser(null);
  };

  const can = (module: Module, level: "r" | "rw" = "r") => {
    const p = user?.permissions[module];
    return level === "r" ? !!p : p === "rw";
  };

  return <Ctx.Provider value={{ user, settings, loading, login, logout, can, reloadSettings }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth AuthProvider ichida ishlatilishi kerak");
  return c;
}
