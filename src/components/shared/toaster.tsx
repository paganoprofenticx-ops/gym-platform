"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      theme="dark"
      position="top-center"
      richColors
      closeButton
      duration={4500}
      toastOptions={{
        style: {
          background: "rgba(13, 17, 22, 0.96)",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          backdropFilter: "blur(16px)",
          borderRadius: "14px",
        },
      }}
    />
  );
}
