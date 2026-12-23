import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "Bog'cha" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false };

export default function MiniAppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
