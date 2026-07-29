import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "둘둘",
    short_name: "둘둘",
    description: "여러 모임의 일정, 추억, 공지와 쌍둥이 AI 대화를 한곳에 모으는 앱",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f4f8fb",
    theme_color: "#0e9e9a",
    orientation: "any",
    categories: ["social", "lifestyle", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
    shortcuts: [
      { name: "일정 보기", short_name: "일정", url: "/?tab=calendar", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "AI 대화", short_name: "AI", url: "/?tab=ai", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
    ],
  };
}
