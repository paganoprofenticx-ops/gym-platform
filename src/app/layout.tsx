import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Toaster } from "@/components/shared/toaster";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "KINETIC", template: "%s · KINETIC" },
  description: "Plataforma de gestión integral para gimnasios y entrenamientos.",
  applicationName: "KINETIC",
  icons: { icon: "/icons/icon.svg" },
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
      <body className="min-h-dvh antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
