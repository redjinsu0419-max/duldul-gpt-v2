import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "둘둘 - 모임 AI",
    short_name: "둘둘",
    description: "여러 모임의 일정, 추억, AI 대화를 한곳에",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f8fb",
    theme_color: "#0e9e9a",
    orientation: "any",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };
}
