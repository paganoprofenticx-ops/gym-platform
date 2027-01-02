import type { CSSProperties } from "react";
import type { Json } from "@/types/database";

export type GymBranding = {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  welcomeMessage: string;
};

const DEFAULT_BRANDING: GymBranding = {
  primaryColor: "#c4ff3e",
  secondaryColor: "#182028",
  backgroundColor: "#07090b",
  welcomeMessage: "Ingresá a tu espacio de entrenamiento o gestión.",
};

function objectValue(value: Json | undefined): Record<string, Json | undefined> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function validColor(value: Json | undefined, fallback: string): string {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}

export function getGymBranding(settings: Json | null | undefined): GymBranding {
  const root = objectValue(settings ?? undefined);
  const branding = objectValue(root?.branding);
  const welcome = branding?.welcomeMessage;
  return {
    primaryColor: validColor(branding?.primaryColor, DEFAULT_BRANDING.primaryColor),
    secondaryColor: validColor(branding?.secondaryColor, DEFAULT_BRANDING.secondaryColor),
    backgroundColor: validColor(branding?.backgroundColor, DEFAULT_BRANDING.backgroundColor),
    welcomeMessage:
      typeof welcome === "string" && welcome.trim().length > 0
        ? welcome.trim().slice(0, 160)
        : DEFAULT_BRANDING.welcomeMessage,
  };
}

function foregroundFor(hexColor: string): string {
  const channels = hexColor.slice(1).match(/.{2}/g)?.map((channel) => Number.parseInt(channel, 16)) ?? [];
  const [red, green, blue] = channels;
  const luminance = (0.2126 * red! + 0.7152 * green! + 0.0722 * blue!) / 255;
  return luminance > 0.58 ? "#10140b" : "#ffffff";
}

export function gymBrandingStyles(branding: GymBranding): CSSProperties & Record<`--${string}`, string> {
  const primaryRgb = branding.primaryColor
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => Number.parseInt(channel, 16))
    .join(" ");
  return {
    "--primary": branding.primaryColor,
    "--primary-foreground": foregroundFor(branding.primaryColor),
    "--ring": branding.primaryColor,
    "--secondary": branding.secondaryColor,
    "--secondary-foreground": foregroundFor(branding.secondaryColor),
    "--background": branding.backgroundColor,
    "--primary-rgb": primaryRgb,
    "--foreground": foregroundFor(branding.backgroundColor),
    "--card": `color-mix(in srgb, ${branding.backgroundColor} 93%, white)`,
    "--card-elevated": `color-mix(in srgb, ${branding.backgroundColor} 88%, white)`,
    "--popover": `color-mix(in srgb, ${branding.backgroundColor} 91%, white)`,
    "--muted": `color-mix(in srgb, ${branding.backgroundColor} 90%, white)`,
    "--input": `color-mix(in srgb, ${branding.backgroundColor} 82%, white)`,
    "--muted-foreground": `color-mix(in srgb, ${foregroundFor(branding.backgroundColor)} 65%, ${branding.backgroundColor})`,
    "--card-foreground": foregroundFor(branding.backgroundColor),
    "--popover-foreground": foregroundFor(branding.backgroundColor),
    "--accent": branding.secondaryColor,
    "--accent-foreground": foregroundFor(branding.secondaryColor),
  };
}

export function isJsonObject(value: Json): value is { [key: string]: Json | undefined } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
