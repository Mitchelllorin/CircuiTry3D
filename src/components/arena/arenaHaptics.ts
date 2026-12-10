import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

/**
 * The arena's vibrations. In the Play build these go through the phone's
 * haptic motor (Capacitor Haptics); in a browser, navigator.vibrate where the
 * browser has it. Never throws: a phone with no motor just stays still.
 *
 *   partFailed  one firm knock, each time a part on the bench fails
 *   win         a run ends with a winner standing: two quick taps and a hold
 *   lose        a run ends with nothing standing: one long buzz
 */
const native = () => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

const web = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* no vibration on this device */
  }
};

export function buzzPartFailed(): void {
  if (native()) {
    void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
  } else {
    web(60);
  }
}

export function buzzWin(): void {
  if (native()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    window.setTimeout(() => void Haptics.vibrate({ duration: 250 }).catch(() => {}), 220);
  } else {
    web([40, 60, 40, 60, 250]);
  }
}

export function buzzLose(): void {
  if (native()) {
    void Haptics.notification({ type: NotificationType.Error }).catch(() => {});
    window.setTimeout(() => void Haptics.vibrate({ duration: 450 }).catch(() => {}), 150);
  } else {
    web([450]);
  }
}

/**
 * Vibrate with the bench: a knock for each part that fails mid-run, then the
 * win or lose pattern when the run ends. A run is a win when a part is still
 * standing at the end (a battle's champion, or a solo part that came through
 * the ramp) and a loss when nothing is.
 */
export function useArenaHaptics(
  agents: readonly { phase: string }[],
  status: string,
): void {
  const failed = agents.filter((agent) => agent.phase === "failed").length;
  const prevFailed = useRef(failed);
  const prevStatus = useRef(status);
  useEffect(() => {
    const ended = status === "complete" && prevStatus.current === "battling";
    if (ended) {
      const standing = agents.some((agent) => agent.phase !== "failed");
      // A battle always crowns its last part standing.
      if (standing || agents.length > 1) buzzWin();
      else buzzLose();
    } else if (status === "battling" && failed > prevFailed.current) {
      buzzPartFailed();
    }
    prevFailed.current = failed;
    prevStatus.current = status;
  }, [agents, failed, status]);
}
