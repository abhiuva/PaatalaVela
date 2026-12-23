import { NextResponse } from "next/server";
import { BRAND } from "@/config/brand";

export function GET() {
  return NextResponse.json({
    id: "/",
    name: BRAND.name,
    short_name: BRAND.shortName,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#101516",
    theme_color: "#101516",
    description: BRAND.description,
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json; charset=utf-8" } });
}
