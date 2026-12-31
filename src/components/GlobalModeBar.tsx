import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useWorkspaceMode } from "../context/WorkspaceModeContext";
import { useTheme } from "../context/ThemeContext";
import type { WorkspaceMode } from "./builder/types";
import "../styles/builder-ui.css";
import { Logo3D } from "./builder/branding/Logo3D";
import { NavGlyph } from "./navGlyphs";

type TabConfig = {
  mode: WorkspaceMode;
  label: string;
  title: string;
};

type ModeBarScrollState = {
  canScrollLeft: boolean;
  canScrollRight: boolean;
};

/* All navigation tabs rendered directly in the scrollable bar.
   Every tab is a drawn glyph plus its printed name: one visual language for the
   whole row, so nothing in it is the odd coloured blob.
   The Arena is not one of them: it opens from the top of the right-hand rail
   in the workspace, under the shield-and-swords mark every family app shares. */
const NAV_TABS: TabConfig[] = [
  { mode: "build",        label: "Build",       title: "Component builder and circuit designer" },
  { mode: "practice",     label: "Practice",    title: "Guided worksheets and W.I.R.E. problems" },
  { mode: "troubleshoot", label: "Troubleshoot",title: "Fix broken circuits and restore current flow" },
  { mode: "learn",        label: "Learn",       title: "Take the guided tour" },
  { mode: "help",         label: "Help",        title: "W.I.R.E. guide, shortcuts, and reference" },
  { mode: "wire-guide",   label: "Wire Guide",  title: "Wire guide, formulas, and gauge recommendations" },
  { mode: "textbook",     label: "Textbook",    title: "Year 1 & Year 2 Electrical Studies Textbook" },
  { mode: "pricing",      label: "Pricing",     title: "Pricing" },
  { mode: "arcade",       label: "Arcade",      title: "Circuit Arcade" },
  { mode: "classroom",    label: "Classroom",   title: "Classroom" },
  { mode: "community",    label: "Community",   title: "Community" },
  { mode: "gallery",      label: "Gallery",     title: "Cinematic gallery — your captured shots and fly-throughs" },
  { mode: "account",      label: "Account",     title: "Account" },
];

export function GlobalModeBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { workspaceMode, setWorkspaceMode } = useWorkspaceMode();
  const { theme, toggleTheme } = useTheme();
  const modeBarRef = useRef<HTMLDivElement>(null);
  const [modeBarScrollState, setModeBarScrollState] = useState<ModeBarScrollState>({
    canScrollLeft: false,
    canScrollRight: false,
  });

  const [peekMode, setPeekMode] = useState<WorkspaceMode | null>(null);
  const peekTimer = useRef<number | null>(null);

  const isWorkspacePage = location.pathname === "/app";
  const isLandingPage = location.pathname === "/";

  const checkModeBarScroll = useCallback(() => {
    const container = modeBarRef.current;
    if (!container) {
      return;
    }
    const tolerance = 2;
    const canScrollLeft = container.scrollLeft > tolerance;
    const canScrollRight = container.scrollLeft + container.clientWidth < container.scrollWidth - tolerance;
    setModeBarScrollState({ canScrollLeft, canScrollRight });
  }, []);

  const trackPeek = useCallback(() => {
    const container = modeBarRef.current;
    if (!container) {
      return;
    }
    const middle = container.scrollLeft + container.clientWidth / 2;
    let nearest: WorkspaceMode | null = null;
    let nearestGap = Infinity;
    container.querySelectorAll<HTMLElement>("[data-mode]").forEach((el) => {
      const gap = Math.abs(el.offsetLeft + el.offsetWidth / 2 - middle);
      if (gap < nearestGap) {
        nearestGap = gap;
        nearest = (el.dataset.mode as WorkspaceMode) ?? null;
      }
    });
    setPeekMode(nearest);
    if (peekTimer.current !== null) {
      window.clearTimeout(peekTimer.current);
    }
    peekTimer.current = window.setTimeout(() => setPeekMode(null), 1400);
  }, []);

  useEffect(() => {
    const container = modeBarRef.current;
    if (!container) {
      return;
    }
    const onScroll = () => {
      checkModeBarScroll();
      trackPeek();
    };
    // A mouse has no sideways swipe. When the row is wider than the window, the
    // wheel moves it along, so the tabs at the far end are always reachable on a
    // PC (Store app on a laptop, 31 Dec 2026: Gallery, Account and Settings sat
    // past the edge with no way to get to them).
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        return;
      }
      if (container.scrollWidth <= container.clientWidth + 2) {
        return;
      }
      event.preventDefault();
      container.scrollLeft += event.deltaY;
    };
    checkModeBarScroll();
    container.addEventListener("scroll", onScroll, { passive: true });
    container.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", checkModeBarScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", onScroll);
      container.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", checkModeBarScroll);
      if (peekTimer.current !== null) {
        window.clearTimeout(peekTimer.current);
      }
    };
  }, [checkModeBarScroll, trackPeek]);

  const handleModeClick = useCallback(
    (mode: WorkspaceMode) => {
      setWorkspaceMode(mode);

      // Standalone pages with dedicated routes
      if (mode === "gallery") {
        navigate("/gallery");
        return;
      }
      // The arena is a workspace mode of the builder, not a page of its own:
      // Builder mounts ArenaView itself when the mode is "arena", and the
      // /arena route it used to have is gone. It therefore falls through to the
      // anchor below with every other workspace tool — set the mode, make sure
      // we are on /app, and let the workspace open it. Sending it to a route of
      // its own is what made the mode bar and the arena disagree about which
      // surface was on screen.

      // Keep all workspace-bound tools anchored to the main workspace shell
      if (!isWorkspacePage) {
        navigate("/app");
      }
    },
    [setWorkspaceMode, navigate, isWorkspacePage],
  );

  // Don't show on landing page
  if (isLandingPage) {
    return null;
  }

  const captionMode = peekMode ?? workspaceMode;
  const captionLabel =
    NAV_TABS.find((tab) => tab.mode === captionMode)?.label ??
    (captionMode === "settings" ? "Settings" : null);

  return (
    <>
      {modeBarScrollState.canScrollLeft && (
        <div className="mode-bar-scroll-indicator mode-bar-scroll-indicator--left" aria-hidden="true">
          <span className="scroll-indicator-arrow">‹</span>
        </div>
      )}
      <div
        className="workspace-mode-bar workspace-mode-bar--global"
        ref={modeBarRef}
        data-can-scroll={
          modeBarScrollState.canScrollLeft && modeBarScrollState.canScrollRight
            ? "both"
            : modeBarScrollState.canScrollLeft
              ? "left"
              : modeBarScrollState.canScrollRight
                ? "right"
                : undefined
        }
      >
        {/* Brand home link */}
        <Link
          to="/"
          className="mode-tab mode-tab--icon-only mode-tab--brand"
          aria-label="CircuiTry3D – Home"
          title="Home"
        >
          <Logo3D className="mode-brand-logo" />
        </Link>

        {NAV_TABS.map((tab) => (
          <button
            key={tab.mode}
            type="button"
            className="mode-tab"
            data-mode={tab.mode}
            data-active={workspaceMode === tab.mode ? "true" : undefined}
            onClick={() => handleModeClick(tab.mode)}
            aria-label={`${tab.label} mode`}
            title={tab.title}
          >
            <NavGlyph name={tab.mode} className="mode-icon mode-icon--glyph" />
            <span className="mode-label">{tab.label}</span>
          </button>
        ))}

        {modeBarScrollState.canScrollRight && (
          <div className="mode-bar-scroll-indicator mode-bar-scroll-indicator--inline" aria-hidden="true">
            <span className="scroll-indicator-arrow">›</span>
          </div>
        )}

        {/* Settings */}
        <button
          type="button"
          className="mode-tab mode-tab--settings"
          data-mode="settings"
          data-active={workspaceMode === "settings" ? "true" : undefined}
          onClick={() => handleModeClick("settings")}
          aria-label="Settings"
          title="App settings — logo, graphics, workspace, accessibility"
        >
          <NavGlyph name="settings" className="mode-icon mode-icon--glyph" />
          <span className="mode-label">Settings</span>
        </button>

        {/* Theme toggle */}
        <button
          type="button"
          className="mode-tab mode-tab--theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          <NavGlyph
            name={theme === "dark" ? "sun" : "moon"}
            className="mode-icon mode-icon--glyph"
          />
          <span className="mode-label">{theme === "dark" ? "Light" : "Dark"}</span>
        </button>
      </div>

      {captionLabel && (
        <div className="mode-bar-caption" aria-hidden="true">
          {captionLabel}
        </div>
      )}
    </>
  );
}

export default GlobalModeBar;
