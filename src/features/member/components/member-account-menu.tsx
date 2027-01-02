"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, CreditCard, Download, Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { usePwa } from "@/components/shared/pwa-provider";

/** Menú del nombre en la barra superior: perfil, plan, install (si aplica) y salir. */
export function MemberAccountMenu({ displayName }: { displayName: string }) {
  const [open, setOpen] = useState(false);
  const [installing, startInstalling] = useTransition();
  const { canInstall, install } = usePwa();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex max-w-36 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
      >
        <span className="truncate">{displayName}</span>
        <ChevronDown className={`size-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Opciones de cuenta"
          className="absolute right-0 top-full z-30 mt-2 w-48 rounded-xl border border-white/[0.12] bg-[#0e1218] p-1.5 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85)]"
        >
          <Link
            href="/mi/perfil"
            prefetch={false}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-white/[0.06]"
          >
            <UserRound className="size-4 text-primary" />
            Mi perfil
          </Link>
          <Link
            href="/mi?tab=membership"
            prefetch={false}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-white/[0.06]"
          >
            <CreditCard className="size-4 text-primary" />
            Mi plan
          </Link>
          {canInstall ? (
            <button
              type="button"
              role="menuitem"
              disabled={installing}
              onClick={() =>
                startInstalling(async () => {
                  const accepted = await install();
                  if (accepted) {
                    toast.success("KINETIC se está instalando");
                    setOpen(false);
                  }
                })
              }
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-white/[0.06] disabled:opacity-50"
            >
              {installing ? <Loader2 className="size-4 animate-spin text-primary" /> : <Download className="size-4 text-primary" />}
              Instalar app
            </button>
          ) : null}
          <div className="my-1 border-t border-white/[0.08]" />
          <SignOutButton
            className="w-full justify-start rounded-lg px-3 py-2 text-sm"
            onClick={() => setOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
