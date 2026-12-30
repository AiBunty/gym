import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wani's Club Level Up — Admin",
    short_name: "LevelUp Admin",
    description: "Admin panel for Wani's Club Level Up — members, attendance, leads, events and payments.",
    start_url: "/admin",
    scope: "/admin",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#ff6500",
    icons: [
      { src: "/admin-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/admin-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/admin-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
