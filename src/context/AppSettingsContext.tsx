import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { isGraphicsLevel, type GraphicsLevel } from "../lib/graphicsLevels";

/**
 * Unified, persisted application settings.
 *
 * One JSON blob in localStorage under APP_SETTINGS_STORAGE_KEY. The static
 * landing page (public/landing.html) reads the same key to drive the WebGL 3D
 * logo, so the shape of `logo3d` is a cross-boundary contract — keep it stable.
 */
export const APP_SETTINGS_STORAGE_KEY = "circuitry:app-settings";

export type AppSettings = {
  logo3d: {
    visible: boolean;
    opacity: number; // 0-100
    rotationSpeed: number; // 0-100 → animation speed
    swingAngle: number; // 0-100 → max yaw (deg)
    depth: number; // 0-100 → extrusion depth
    glow: number; // 0-100 → emissive intensity
  };
  graphics: {
    /** The one Graphics choice (lib/graphicsLevels); the fields below follow it. */
    level: GraphicsLevel;
    quality: number; // 0-100
    pixelRatioCap: number; // 100-300 (÷100 = DPR cap)
    targetFps: number; // 30-120
    antialias: boolean;
    geometryDetail: number; // 0-100
  };
  workspace: {
    bgBrightness: number; // 0-100 → 3D scene background lightness
    bgHue: number; // 0-360 → 3D scene background tint
    bgDrift: boolean; // the background colour shifts slowly through deep blues and violets
    gridBrightness: number; // 0-100
    gridLineWidth: number; // 1-5
    gridHue: number; // 0-360
    snapToGrid: boolean;
    cameraSensitivity: number; // 0-100
    centerInView: boolean; // keep the circuit centered in the space panels leave
    translucentMenus: boolean; // see-through menus/cards so the workspace shows through
  };
  simulation: {
    currentFlowSpeed: number; // 0-100
    animationsEnabled: boolean;
    // Whether a component under electrical stress physically trembles in the
    // 3D scene.
    //
    // DEFAULTS TO OFF. A trembling part is not what a part under electrical
    // stress does — it heats, discolours, swells and lets go, and every one of
    // those is real and already rendered. The shake was the one effect with no
    // physical claim behind it, which is why it read as gimmicky next to the
    // rest, and at close range it is actively harmful: it blurs the scorch and
    // the swelling, which are the things worth watching.
    //
    // Off leaves heat, colour, smoke and failure untouched: the part still
    // cooks and still dies, it just does it without vibrating. Still a setting,
    // for anyone who wants it back.
    componentShake: boolean;
  };
  accessibility: {
    reducedMotion: boolean;
    uiScale: number; // 80-140 (%)
    highContrast: boolean;
    soundVolume: number; // 0-100
    /** The beat that plays while the parts dance (public/js/show-beat.js). */
    showMusic: boolean;
  };
};

export type SettingsCategory = keyof AppSettings;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  logo3d: {
    visible: true,
    opacity: 100,
    rotationSpeed: 50,
    swingAngle: 55,
    depth: 50,
    glow: 60,
  },
  graphics: {
    level: "auto",
    quality: 75,
    pixelRatioCap: 200,
    targetFps: 60,
    antialias: true,
    geometryDetail: 70,
  },
  workspace: {
    // Near-black (Mitchell, 31 Dec 2026: the navy "is dulling everything").
    bgBrightness: 12,
    bgHue: 222,
    bgDrift: false,
    gridBrightness: 50,
    gridLineWidth: 1,
    gridHue: 210,
    snapToGrid: true,
    cameraSensitivity: 50,
    centerInView: true,
    translucentMenus: true,
  },
  simulation: {
    currentFlowSpeed: 50,
    animationsEnabled: true,
    componentShake: false,
  },
  accessibility: {
    reducedMotion: false,
    uiScale: 100,
    highContrast: false,
    soundVolume: 70,
    showMusic: true,
  },
};

/** What each Graphics level sets the older per-viewer fields to. */
const LEVEL_FIELDS: Record<GraphicsLevel, Omit<AppSettings["graphics"], "level">> = {
  auto: { quality: 75, pixelRatioCap: 200, targetFps: 60, antialias: true, geometryDetail: 70 },
  low: { quality: 45, pixelRatioCap: 150, targetFps: 30, antialias: false, geometryDetail: 40 },
  medium: { quality: 80, pixelRatioCap: 200, targetFps: 60, antialias: true, geometryDetail: 70 },
  high: { quality: 100, pixelRatioCap: 200, targetFps: 60, antialias: true, geometryDetail: 100 },
};

const clamp = (value: number, min: number, max: number) => {
  if (typeof value !== "number" || Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
};

// Per-key numeric bounds so a corrupt/old stored value can't break the UI.
const BOUNDS: Record<string, [number, number]> = {
  "logo3d.opacity": [0, 100],
  "logo3d.rotationSpeed": [0, 100],
  "logo3d.swingAngle": [0, 100],
  "logo3d.depth": [0, 100],
  "logo3d.glow": [0, 100],
  "graphics.quality": [0, 100],
  "graphics.pixelRatioCap": [100, 300],
  "graphics.targetFps": [30, 120],
  "graphics.geometryDetail": [0, 100],
  "workspace.bgBrightness": [0, 100],
  "workspace.bgHue": [0, 360],
  "workspace.gridBrightness": [0, 100],
  "workspace.gridLineWidth": [1, 5],
  "workspace.gridHue": [0, 360],
  "workspace.cameraSensitivity": [0, 100],
  "simulation.currentFlowSpeed": [0, 100],
  "accessibility.uiScale": [80, 140],
  "accessibility.soundVolume": [0, 100],
};

function mergeWithDefaults(stored: unknown): AppSettings {
  const base: AppSettings = JSON.parse(JSON.stringify(DEFAULT_APP_SETTINGS));
  if (!stored || typeof stored !== "object") return base;
  const parsed = stored as Record<string, Record<string, unknown>>;

  (Object.keys(base) as SettingsCategory[]).forEach((cat) => {
    const group = parsed[cat];
    if (!group || typeof group !== "object") return;
    const target = base[cat] as Record<string, unknown>;
    Object.keys(target).forEach((key) => {
      const incoming = (group as Record<string, unknown>)[key];
      if (incoming === undefined) return;
      if (cat === "graphics" && key === "level") {
        if (isGraphicsLevel(incoming)) target[key] = incoming;
      } else if (typeof target[key] === "boolean") {
        if (typeof incoming === "boolean") target[key] = incoming;
      } else if (typeof target[key] === "number" && typeof incoming === "number") {
        const bound = BOUNDS[`${cat}.${key}`];
        target[key] = bound ? clamp(incoming, bound[0], bound[1]) : incoming;
      }
    });
  });
  return base;
}

// The background default went 35 → 60 on 2026-09-26. Everyone who had opened
// the app already had the whole blob saved, 35 included, so a new default alone
// never reached them — which is why "it's so dark" kept coming back unchanged.
// Lift a saved 35 once; a value someone actually chose is left alone.
const BG_LIFT_KEY = "circuitry:bg-default-60";
const OLD_BG_DEFAULT = 35;
const BG_DARK_KEY = "circuitry:bg-default-12";
const PREVIOUS_BG_DEFAULT = 60;

function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_APP_SETTINGS;
  try {
    const raw = window.localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    const merged = mergeWithDefaults(raw ? JSON.parse(raw) : null);
    if (window.localStorage.getItem(BG_LIFT_KEY) !== "1") {
      if (merged.workspace.bgBrightness === OLD_BG_DEFAULT) {
        merged.workspace.bgBrightness = DEFAULT_APP_SETTINGS.workspace.bgBrightness;
      }
      window.localStorage.setItem(BG_LIFT_KEY, "1");
    }
    // 31 Dec 2026: the default went from the navy at 60 to near-black. Move a
    // saved 60 down once, the same way 35 was lifted; a value someone chose stays.
    if (window.localStorage.getItem(BG_DARK_KEY) !== "1") {
      if (merged.workspace.bgBrightness === PREVIOUS_BG_DEFAULT) {
        merged.workspace.bgBrightness = DEFAULT_APP_SETTINGS.workspace.bgBrightness;
      }
      window.localStorage.setItem(BG_DARK_KEY, "1");
    }
    return merged;
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

type AppSettingsContextValue = {
  settings: AppSettings;
  setSetting: <C extends SettingsCategory, K extends keyof AppSettings[C]>(
    category: C,
    key: K,
    value: AppSettings[C][K],
  ) => void;
  resetCategory: (category: SettingsCategory) => void;
  resetAll: () => void;
};

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  // Persist on every change. The 'storage' event this triggers in OTHER tabs/
  // frames (e.g. the landing iframe) is how the 3D logo updates live.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        APP_SETTINGS_STORAGE_KEY,
        JSON.stringify(settings),
      );
      // Same-document listeners don't get the native 'storage' event, so also
      // emit a custom event for in-app consumers.
      window.dispatchEvent(
        new CustomEvent("circuitry:settings-changed", { detail: settings }),
      );
    } catch {
      // ignore quota / privacy-mode failures
    }
  }, [settings]);

  // Apply the global, document-level effects so a few settings visibly "work".
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.setProperty(
      "--app-ui-scale",
      `${settings.accessibility.uiScale / 100}`,
    );
    root.classList.toggle("app-reduced-motion", settings.accessibility.reducedMotion);
    root.classList.toggle("app-high-contrast", settings.accessibility.highContrast);
  }, [settings.accessibility.uiScale, settings.accessibility.reducedMotion, settings.accessibility.highContrast]);

  const setSetting = useCallback<AppSettingsContextValue["setSetting"]>(
    (category, key, value) => {
      setSettings((prev) => {
        const next = { ...prev, [category]: { ...prev[category], [key]: value } };
        // The part viewer and the schematic still read the old graphics fields
        // (utils/mobilePerformance), so a level sets them too.
        if (category === "graphics" && key === "level") {
          next.graphics = { ...next.graphics, ...LEVEL_FIELDS[value as GraphicsLevel] };
        }
        return next;
      });
    },
    [],
  );

  const resetCategory = useCallback((category: SettingsCategory) => {
    setSettings((prev) => ({
      ...prev,
      [category]: JSON.parse(JSON.stringify(DEFAULT_APP_SETTINGS[category])),
    }));
  }, []);

  const resetAll = useCallback(() => {
    setSettings(JSON.parse(JSON.stringify(DEFAULT_APP_SETTINGS)));
  }, []);

  const value = useMemo(
    () => ({ settings, setSetting, resetCategory, resetAll }),
    [settings, setSetting, resetCategory, resetAll],
  );

  return (
    <AppSettingsContext.Provider value={value}>
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings(): AppSettingsContextValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error("useAppSettings must be used within an AppSettingsProvider");
  }
  return ctx;
}
