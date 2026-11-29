import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { PocketTripProvider } from "@/components/providers/pockettrip-provider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Roboto",
    "sans-serif",
  ],
});

export const metadata: Metadata = {
  title: "PocketTrip — Trợ lý du lịch cá nhân",
  description:
    "Ứng dụng Mobile-First quản lý lịch trình, địa điểm yêu thích, chi tiêu và ngân sách chuyến đi cá nhân.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PocketTrip",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${inter.variable} light`}
      style={{ colorScheme: "light" }}
    >
      <body className="min-h-dvh bg-slate-100 text-foreground font-sans antialiased">
        <PocketTripProvider>
          {children}
          <Toaster position="top-center" theme="light" />
        </PocketTripProvider>
      </body>
    </html>
  );
}
