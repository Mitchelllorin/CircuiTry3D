import { useMemo, useState } from "react";
import { AffiliateDisclosure } from "../affiliate";
import BrandSignature from "../components/BrandSignature";
import StudioCredit from "../components/StudioCredit";
import AppVersionLine from "../components/AppVersionLine";
import {
  useAppSettings,
  type AppSettings,
  type SettingsCategory,
} from "../context/AppSettingsContext";
import { shareEnabled, setShareEnabled } from "../lib/fuseShare";
import { GRAPHICS_LEVELS, resolveLevel } from "../lib/graphicsLevels";
import { isMobile } from "../utils/mobilePerformance";
import "../styles/settings.css";

type SliderControl = {
  kind: "slider";
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  hint?: string;
};

type ToggleControl = {
  kind: "toggle";
  key: string;
  label: string;
  hint?: string;
};

type Control = SliderControl | ToggleControl;

type CategoryConfig = {
  id: SettingsCategory;
  title: string;
  blurb: string;
  controls: Control[];
};

const pct = (v: number) => `${Math.round(v)}%`;

const CONFIG: CategoryConfig[] = [
  {
    id: "logo3d",
    title: "Logo & Branding",
    blurb: "The real WebGL 3D CircuiTry3D logo on the landing page and in-app branding.",
    controls: [
      { kind: "toggle", key: "visible", label: "Show 3D logo" },
      { kind: "slider", key: "opacity", label: "Opacity", min: 0, max: 100, step: 1, format: pct },
      { kind: "slider", key: "rotationSpeed", label: "Rotation speed", min: 0, max: 100, step: 1, format: pct },
      { kind: "slider", key: "swingAngle", label: "Swing angle", min: 0, max: 100, step: 1, format: pct, hint: "How far the logo turns left/right" },
      { kind: "slider", key: "depth", label: "Extrusion depth", min: 0, max: 100, step: 1, format: pct },
    ],
  },
  {
    id: "graphics",
    title: "Graphics",
    // 31 Dec 2026: the five sliders that were here reached only the part
    // viewer, not the builder or the Arena. One choice now, the same four in
    // all three apps of the family (lib/graphicsLevels), and it reaches every
    // 3D view. The old fields stay in the stored blob, derived from the level.
    blurb: "How detailed the 3D picture is. Applies to 3D views opened after the change.",
    controls: [],
  },
  {
    id: "workspace",
    title: "Workspace & Scene",
    blurb: "The 3D builder background, grid, snapping and camera feel. Background, grid and current-flow speed update the scene live.",
    controls: [
      { kind: "slider", key: "bgBrightness", label: "Background brightness", min: 0, max: 100, step: 1, format: pct, hint: "Lightness of the 3D void behind the circuit" },
      { kind: "slider", key: "bgHue", label: "Background colour (hue)", min: 0, max: 360, step: 1, format: (v) => `${v}°` },
      { kind: "toggle", key: "bgDrift", label: "Background colour drift", hint: "The background shifts slowly through deep blues and violets" },
      { kind: "slider", key: "gridBrightness", label: "Grid brightness", min: 0, max: 100, step: 1, format: pct },
      { kind: "slider", key: "gridLineWidth", label: "Grid line width", min: 1, max: 5, step: 1, format: (v) => `${v}px` },
      { kind: "slider", key: "gridHue", label: "Grid color (hue)", min: 0, max: 360, step: 1, format: (v) => `${v}°` },
      { kind: "slider", key: "cameraSensitivity", label: "Camera sensitivity", min: 0, max: 100, step: 1, format: pct },
      { kind: "toggle", key: "snapToGrid", label: "Snap components to grid" },
      { kind: "toggle", key: "centerInView", label: "Center circuit in available space", hint: "Keep the circuit centered in the area left visible by open panels" },
      { kind: "toggle", key: "translucentMenus", label: "See-through menus", hint: "Make menus and coach cards translucent so you can still see the workspace behind them" },
    ],
  },
  {
    id: "simulation",
    title: "Simulation",
    blurb: "How circuit simulation and current-flow animation behave.",
    controls: [
      { kind: "slider", key: "currentFlowSpeed", label: "Current flow speed", min: 0, max: 100, step: 1, format: pct },
      { kind: "toggle", key: "animationsEnabled", label: "Enable flow animations" },
      { kind: "toggle", key: "componentShake", label: "Components tremble under stress", hint: "Parts being driven past their rating vibrate in the 3D scene. Turn this off for a steadier, more instrument-like look — heat, smoke and failure are unaffected" },
    ],
  },
  {
    id: "accessibility",
    title: "Accessibility",
    blurb: "Comfort and inclusivity options. These apply across the whole app.",
    controls: [
      { kind: "slider", key: "uiScale", label: "UI scale", min: 80, max: 140, step: 5, format: pct },
      { kind: "slider", key: "soundVolume", label: "Sound volume", min: 0, max: 100, step: 1, format: pct },
      { kind: "toggle", key: "showMusic", label: "Music for the dancing parts", hint: "The beat that plays when the parts dance on an idle board. Sound volume sets how loud" },
      { kind: "toggle", key: "reducedMotion", label: "Reduce motion" },
      { kind: "toggle", key: "highContrast", label: "High contrast" },
    ],
  },
];

/**
 * Settings → Graphics: the same four choices, in the same words, as
 * ThePrints3D and AutoMotive3D.
 */
function GraphicsLevelRow() {
  const { settings, setSetting } = useAppSettings();
  const level = settings.graphics.level;
  const autoIs = resolveLevel("auto", isMobile(), (navigator as Navigator & { deviceMemory?: number }).deviceMemory);
  const autoName = GRAPHICS_LEVELS.find((l) => l.id === autoIs)?.label ?? "";
  return (
    <div className="settings-row">
      <span className="settings-row__label">
        Picture
        <small>On this device Auto means {autoName}.</small>
      </span>
      <div className="settings-choices" role="radiogroup" aria-label="Graphics">
        {GRAPHICS_LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={level === l.id}
            className={`settings-choice${level === l.id ? " is-on" : ""}`}
            onClick={() => setSetting("graphics", "level", l.id)}
          >
            <span className="settings-choice__text">
              <b>{l.label}</b>
              <small>{l.hint}</small>
            </span>
            <span className="settings-choice__mark" aria-hidden>
              ✓
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Share my runs: the one switch for F.U.S.E. sharing. It lives outside the
 * settings context because the sync reads it straight from storage
 * ("fuse:share"); on by default, off stays off. Same words as AutoMotive3D.
 */
function FuseShareRow() {
  const [on, setOn] = useState(() => shareEnabled());
  return (
    <label className="settings-row settings-row--toggle">
      <span className="settings-row__label">
        Share my runs (anonymous)
        <small>
          Every Arena run is recorded: which part, how it failed or held, the reading against its rating.
          Shared, it goes into the F.U.S.E. record across the 3D family apps. No name, no account, no device id.
        </small>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className={`settings-switch${on ? " is-on" : ""}`}
        onClick={() => {
          setOn(!on);
          setShareEnabled(!on);
        }}
      >
        <span className="settings-switch__thumb" />
      </button>
    </label>
  );
}

export default function Settings({ embedded = false }: { embedded?: boolean }) {
  const { settings, setSetting, resetCategory, resetAll } = useAppSettings();
  const [activeId, setActiveId] = useState<SettingsCategory>(CONFIG[0].id);

  const active = useMemo(
    () => CONFIG.find((c) => c.id === activeId) ?? CONFIG[0],
    [activeId],
  );

  const group = settings[active.id] as Record<string, number | boolean>;

  return (
    <div className={`settings-page${embedded ? " settings-page--embedded" : ""}`}>
      {!embedded && (
        <header className="settings-page__header">
          <BrandSignature size="md" />
          <div>
            <h1>Settings</h1>
            <p>Tune every part of CircuiTry3D. Changes save automatically.</p>
          </div>
          <button type="button" className="settings-reset settings-reset--all" onClick={resetAll}>
            Reset everything
          </button>
        </header>
      )}

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings categories">
          {CONFIG.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`settings-nav__item${c.id === activeId ? " is-active" : ""}`}
              onClick={() => setActiveId(c.id)}
              aria-current={c.id === activeId}
            >
              {c.title}
            </button>
          ))}
        </nav>

        <section className="settings-panel" aria-label={active.title}>
          <div className="settings-panel__head">
            <div>
              <h2>{active.title}</h2>
              <p>{active.blurb}</p>
            </div>
            <button
              type="button"
              className="settings-reset"
              onClick={() => resetCategory(active.id)}
            >
              Reset section
            </button>
          </div>

          <div className="settings-controls">
            {active.controls.map((ctrl) => {
              if (ctrl.kind === "toggle") {
                const checked = Boolean(group[ctrl.key]);
                return (
                  <label key={ctrl.key} className="settings-row settings-row--toggle">
                    <span className="settings-row__label">
                      {ctrl.label}
                      {ctrl.hint ? <small>{ctrl.hint}</small> : null}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      className={`settings-switch${checked ? " is-on" : ""}`}
                      onClick={() =>
                        setSetting(
                          active.id,
                          ctrl.key as keyof AppSettings[typeof active.id],
                          !checked as never,
                        )
                      }
                    >
                      <span className="settings-switch__thumb" />
                    </button>
                  </label>
                );
              }

              const value = Number(group[ctrl.key]);
              return (
                <div key={ctrl.key} className="settings-row settings-row--slider">
                  <div className="settings-row__top">
                    <span className="settings-row__label">
                      {ctrl.label}
                      {ctrl.hint ? <small>{ctrl.hint}</small> : null}
                    </span>
                    <span className="settings-row__value">
                      {ctrl.format ? ctrl.format(value) : value}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={value}
                    onChange={(e) =>
                      setSetting(
                        active.id,
                        ctrl.key as keyof AppSettings[typeof active.id],
                        Number(e.target.value) as never,
                      )
                    }
                  />
                </div>
              );
            })}
            {active.id === "graphics" && <GraphicsLevelRow />}
            {active.id === "simulation" && <FuseShareRow />}
          </div>

          {/* The standing disclosure.
              The per-link one on the leaderboard covers the moment of the
              click; this one covers the app. It is placed where someone who
              wonders "does this thing make money off what it recommends?"
              would go looking, and it renders nothing until the links actually
              carry a tracking id — so it can never claim a commission that
              does not exist. */}
          <AffiliateDisclosure className="settings-affiliate-disclosure" />

          {/* Website + studio credit. Settings is the other place people look
              for "who made this / where does it live", so it sits under the
              disclosure rather than getting a section of its own. */}
          <StudioCredit />
          <AppVersionLine />
        </section>
      </div>
    </div>
  );
}
