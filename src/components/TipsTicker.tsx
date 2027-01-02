import { useCallback, useEffect, useRef, useState } from "react";
import CIRCUIT_TIPS_FACTS from "../data/circuitTipsFacts";
import { AskAboutTip } from "./AskAboutTip";
import FamilyIcon from "./FamilyIcon";

const ROTATION_INTERVAL_MS = 45000;
const STARTUP_DELAY_MS = 90000;
const ONBOARDING_CHECK_INTERVAL_MS = 10000;
const DISMISSED_STORAGE_KEY = "circuitry3d:tips-ticker:dismissed:v1";
const CIRCUIT_SWEEP_DISMISSED_KEY = "circuitry3d:circuit-sweep:dismissed:v1";

// Onboarding is now the guided tour, full stop. This used to require the tour AND
// the old interactive tutorial to be finished; that tutorial is gone, and its
// progress key never advances any more, so keeping it in the test would have held
// the tips ticker back forever.
function hasCompletedOnboarding(): boolean {
  try {
    return window.localStorage.getItem(CIRCUIT_SWEEP_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function getRandomIndex(length: number, exclude: number): number {
  if (length <= 1) {
    return 0;
  }
  let next = Math.floor(Math.random() * length);
  if (next === exclude) {
    next = (next + 1) % length;
  }
  return next;
}

export function TipsTicker() {
  const [askOpen, setAskOpen] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState(() =>
    hasCompletedOnboarding(),
  );

  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISSED_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [ready, setReady] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.floor(Math.random() * CIRCUIT_TIPS_FACTS.length),
  );
  const [visible, setVisible] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (onboardingComplete) {
      return;
    }
    const checkCompletion = () => {
      if (hasCompletedOnboarding()) {
        setOnboardingComplete(true);
      }
    };
    checkCompletion();
    window.addEventListener("storage", checkCompletion);
    document.addEventListener("visibilitychange", checkCompletion);
    const timer = setInterval(() => {
      checkCompletion();
    }, ONBOARDING_CHECK_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", checkCompletion);
      document.removeEventListener("visibilitychange", checkCompletion);
    };
  }, [onboardingComplete]);

  // Delay initial appearance so the ticker doesn't pop up the moment the
  // workspace loads, giving users time to orient themselves first.
  useEffect(() => {
    if (dismissed || !onboardingComplete) {
      return;
    }
    const timer = setTimeout(() => setReady(true), STARTUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [dismissed, onboardingComplete]);

  const advance = useCallback(() => {
    setVisible(false);
    setTimeout(() => {
      setCurrentIndex((prev) =>
        getRandomIndex(CIRCUIT_TIPS_FACTS.length, prev),
      );
      setVisible(true);
    }, 300);
  }, []);

  useEffect(() => {
    if (dismissed || !ready) {
      return;
    }
    intervalRef.current = setInterval(advance, ROTATION_INTERVAL_MS);
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
      }
    };
  }, [dismissed, ready, advance]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_STORAGE_KEY, "true");
    } catch {
      // ignore storage errors
    }
  };

  const handleNext = () => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
    }
    advance();
    if (!dismissed) {
      intervalRef.current = setInterval(advance, ROTATION_INTERVAL_MS);
    }
  };

  if (
    dismissed ||
    !onboardingComplete ||
    !ready ||
    CIRCUIT_TIPS_FACTS.length === 0
  ) {
    return null;
  }

  const entry = CIRCUIT_TIPS_FACTS[currentIndex];

  return (
    <>
      {askOpen && (
        <AskAboutTip entry={entry} onClose={() => setAskOpen(false)} />
      )}
      <div className="tips-ticker" role="status" aria-live="polite" aria-atomic="true">
        <span
          className={`tips-ticker__badge tips-ticker__badge--${entry.kind}`}
          aria-label={entry.kind === "tip" ? "Tip" : entry.kind === "trick" ? "Trick" : "Did you know"}
        >
          {entry.kind === "tip" ? <><FamilyIcon name="bulb" /> Tip</> : entry.kind === "trick" ? <><FamilyIcon name="wrench" /> Trick</> : <><FamilyIcon name="bolt" /> Fact</>}
        </span>
        <span className={`tips-ticker__text${visible ? " tips-ticker__text--visible" : ""}`}>
          {entry.text}
        </span>
        <div className="tips-ticker__actions">
          <button
            type="button"
            className="tips-ticker__btn tips-ticker__btn--ask"
            onClick={() => setAskOpen(true)}
            aria-label="Ask about this topic"
            title="Ask me about this"
          >
            <FamilyIcon name="chat" />
          </button>
          <button
            type="button"
            className="tips-ticker__btn"
            onClick={handleNext}
            aria-label="Next tip"
            title="Next tip"
          >
            →
          </button>
          <button
            type="button"
            className="tips-ticker__btn tips-ticker__btn--dismiss"
            onClick={handleDismiss}
            aria-label="Dismiss tips"
            title="Dismiss"
          >
            ×
          </button>
        </div>
      </div>
    </>
  );
}

export default TipsTicker;
