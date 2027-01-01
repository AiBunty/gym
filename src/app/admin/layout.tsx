import AdminShell from "@/components/AdminShell";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Admin | Wani's Club Level Up",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "LevelUp Admin",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
  icons: {
    apple: "/apple-touch-icon.png",
    icon: "/admin-icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#ff6500",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
