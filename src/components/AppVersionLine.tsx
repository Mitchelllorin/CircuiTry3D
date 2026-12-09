import { useEffect, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/**
 * "Version 1.0.2012" at the foot of Settings.
 *
 * Without it there was no way to tell, from the phone, which build was
 * installed, and a phone on an old build looks exactly like a release that
 * never shipped. On Android it is the installed app's own version (the one
 * Play shows); on the web it says it is the web build.
 */
export default function AppVersionLine() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      setVersion("web");
      return;
    }
    CapacitorApp.getInfo()
      .then((info) => setVersion(`${info.version} (${info.build})`))
      .catch(() => setVersion(null));
  }, []);
  if (!version) return null;
  return (
    <p className="settings-version" aria-label={`App version ${version}`}>
      Version {version}
    </p>
  );
}
