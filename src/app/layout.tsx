import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Toaster } from "@/components/shared/toaster";
import { PwaProvider } from "@/components/shared/pwa-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "KINETIC", template: "%s · KINETIC" },
  description: "Plataforma de gestión integral para gimnasios y entrenamientos.",
  applicationName: "KINETIC",
  manifest: "/manifest.webmanifest",
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KINETIC",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0d0f",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className="dark">
      <head>
        <link
          rel="apple-touch-startup-image"
          href="/icons/splash-1170x2532.png"
          media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)"
        />
      </head>
      <body className="min-h-dvh antialiased">
        <PwaProvider>
          {children}
          <Toaster />
        </PwaProvider>
      </body>
    </html>
  );
}
