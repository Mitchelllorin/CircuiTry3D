import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/**
 * WHICH BUILD THIS IS, worded the way ThePrints3D words it under its Launch
 * button (Mitchell, 23 Dec 2026: the build / version number goes "on the
 * landing page of each app just underneath the launch button like it is on
 * ThePrints3D").
 *
 * The number is the installed app's own, read from Android at run time, so it
 * is always the one Play shows in "About this app" and nobody has to type it.
 * The release build names every version 1.0.<version code>, so the label only
 * adds the build when a typed release name hides it: "Version 1.0.2016", or
 * "Version 2.1 (build 2016)". The web build has no build number and says so.
 */
export function versionLabel(version: string, build: string): string {
  const v = version.trim();
  const b = build.trim();
  if (!v) return "";
  if (!b || v === "web" || v.endsWith(`.${b}`)) return `Version ${v}`;
  return `Version ${v} (build ${b})`;
}

/** The label for this install, or "" if Android cannot say. */
export async function readAppVersionLabel(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return versionLabel("web", "");
  try {
    const info = await CapacitorApp.getInfo();
    return versionLabel(String(info.version ?? ""), String(info.build ?? ""));
  } catch {
    return "";
  }
}
