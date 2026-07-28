import type { Metadata, Viewport } from "next";
import "./globals.css";
import ClientErrorBoundary from "./ClientErrorBoundary";

export const metadata: Metadata = {
  title: "둘둘 | 여러 모임을 한곳에",
  description: "가족, 친구, 동료 모임의 일정과 추억, AI 대화를 한곳에 모으는 앱",
  other: { "codex-preview": "development" },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icon-192.png",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "둘둘" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#f4f8fb",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body><ClientErrorBoundary label="전체 화면">{children}</ClientErrorBoundary></body></html>;
}
