export type BuilderInvokeAction =
  | "toggle-wire-mode"
  | "toggle-rotate-mode"
  | "add-junction"
  | "auto-arrange"
  | "reset-camera"
  | "fit-screen"
  | "tour-focus"
  | "toggle-current-flow"
  | "toggle-polarity"
  | "cycle-layout"
  | "open-measurement-tools"
  | "cycle-wire-routing"
  | "set-wire-routing"
  | "toggle-grid"
  | "toggle-labels"
  | "load-preset"
  | "generate-practice"
  | "practice-help"
  | "show-wire-guide"
  | "show-shortcuts"
  | "show-about"
  | "open-arena"
  | "export-arena"
  | "open-logo-settings"
  | "open-workspace-skins"
  | "set-tool"
  | "undo"
  | "redo"
  | "clear-workspace"
  | "run-simulation"
  | "set-wire-profile"
  | "lock-circuit"
  | "unlock-circuit"
  | "zoom-in"
  | "zoom-out"
  | "cinematic-play"
  | "cinematic-stop"
  | "cinematic-capture"
  | "cinematic-record-start"
  | "cinematic-record-stop"
  | "cinematic-add-waypoint"
  | "cinematic-clear-waypoints"
  | "set-grid-style"
  | "apply-scene-settings"
  | "set-environment"
  | "set-view-insets"
  | "set-explode"
  | "set-details"
  | "set-part-thermals"
  | "set-ui-busy"
  | "load-payoff"
  | "run-payoff-flow";

export type MeterMode = "voltage" | "current" | "resistance" | "scope";

export type LegacyMeterState = {
  mode: MeterMode;
  armed: boolean;
  reading: string;
  subreading: string;
  instructions: string;
  probeA: string;
  probeB: string;
};

export type BuilderMessage =
  | {
      type: "builder:add-component";
      payload: { componentType: string; initialProperties?: Record<string, unknown> };
    }
  | { type: "builder:add-junction" }
  /** Move the part just added (held as a ghost) to a point in the frame, in its own CSS pixels. */
  | { type: "builder:move-held"; payload: { x: number; y: number } }
  /** Drop the held part, at a point if one is given, the same as a tap on the board. */
  | { type: "builder:drop-held"; payload?: { x: number; y: number } }
  | { type: "builder:set-analysis-open"; payload: { open: boolean } }
  | {
      type: "builder:invoke-action";
      payload: { action: BuilderInvokeAction; data?: Record<string, unknown> };
    }
  | { type: "builder:request-mode-state" }
  | {
      type: "builder:export-arena";
      payload?: {
        requestId?: string;
        openWindow?: boolean;
        sessionName?: string;
        testVariables?: Record<string, unknown>;
      };
    }
  | { type: "builder:set-meter-mode"; payload: { mode: MeterMode } }
  | { type: "builder:toggle-meter-armed" }
  | { type: "builder:clear-meter" };

export type LegacyCircuitState = {
  /**
   * ISO timestamp produced by the legacy builder when the snapshot was sent.
   * This is used for tutorial step validation (e.g., "did the user run a sim?").
   */
  updatedAt: string;
  /**
   * True while a part is held as a translucent ghost, after pickup but before it
   * is dropped on the grid. The part is already counted in `counts` at pickup, so
   * this is the only way to tell "holding it" from "placed it".
   */
  isPlacing?: boolean;
  /**
   * Per-component thermal inputs from the board — dissipation, the part's own
   * θ and temperature coefficient, and how long it has been carrying current.
   * The physics lives in `src/utils/thermal.ts`; the board only supplies the
   * measurements, because it is the side that has the solved branch currents.
   * Absent on snapshots taken before the first analysis.
   */
  thermal?: Array<{
    id: string;
    label?: string;
    type?: string;
    powerW: number;
    thetaCPerW?: number | null;
    alphaPerC?: number | null;
    referenceResistanceOhm?: number | null;
    currentA?: number | null;
    thermalTimeConstantS?: number | null;
    /** The part's own datasheet temperature limit (°C); absent → family limit. */
    maxTempC?: number | null;
    secondsEnergised?: number | null;
  }>;
  counts: {
    components: number;
    wires: number;
    junctions: number;
    byType: Record<string, number>;
  };
  metrics: {
    voltage: number;
    current: number;
    /** null when open/infinite resistance */
    resistance: number | null;
    power: number;
    /** Effective wire-path resistance from routed geometry + active wire profile. */
    wirePathResistance?: number | null;
    /** Total routed wire length currently represented by the active path model. */
    wireLengthMeters?: number | null;
    /** Reference length used for converting Ω/m to path resistance. */
    wireResistanceReferenceMeters?: number | null;
    /** Conservative wire ampacity limit (typically bundled rating). */
    wireAmpacityLimitA?: number | null;
    /** I / ampacity limit (1.0 = at rating). */
    wireAmpacityUtilization?: number | null;
    /** Wire insulation voltage rating. */
    wireVoltageLimitV?: number | null;
    /** E / voltage limit (1.0 = at rating). */
    wireVoltageUtilization?: number | null;
    /** Non-null when wire profile limits are being exceeded. */
    wireWarning?: string | null;
    /** True when the legacy flow engine reports a complete closed loop. */
    isComplete: boolean;
    /** Diagnostic reason when incomplete (e.g. 'no-battery', 'no-wires'). */
    reason?: string;
    flow?: {
      hasFlow?: boolean;
      reason?: string;
      warning?: string;
      wirePathResistance?: number | null;
      wirePathLengthMeters?: number | null;
      wireResistanceReferenceMeters?: number | null;
      ampacityLimitA?: number | null;
      ampacityUtilization?: number | null;
      voltageLimitV?: number | null;
      voltageUtilization?: number | null;
      thermalMultiplier?: number | null;
    };
  };
};

/**
 * Component metadata for scalable integration of real-world components.
 * This structure supports schematic symbols, preview images, manufacturer data,
 * and other metadata needed for educational and professional use.
 */
export type ComponentMetadata = {
  /** Schematic symbol identifier (e.g., 'ANSI_RESISTOR', 'IEC_CAPACITOR') */
  schematicSymbol?: string;
  /** Path to schematic symbol SVG/PNG for display in library */
  schematicSymbolPath?: string;
  /** Path to component preview image (3D render or photo) */
  previewImagePath?: string;
  /** ASCII/Unicode schematic symbol representation (e.g., '─/\\/\\/─' for resistor) */
  symbolText?: string;
  /** Short description for easy ID (e.g., 'Ohms', 'DC V', 'Farad') */
  symbolDesc?: string;
  /** Unit of measurement (e.g., 'Ω', 'V', 'F', 'H') */
  symbolUnit?: string;
  /** Reference designator (e.g., 'R1', 'C1', 'V1') */
  symbolRef?: string;
  /** Component category for filtering/organization */
  category?: ComponentCategory;
  /** Real-world component data for future integration */
  realWorld?: RealWorldComponentData;
  /** Educational tags for curriculum alignment */
  educationalTags?: string[];
};

export type ComponentCategory =
  | "power"
  | "passive"
  | "semiconductor"
  | "electromechanical"
  | "integrated"
  | "connector"
  | "sensor"
  | "display";

/**
 * Real-world component data structure for future manufacturer/distributor integration.
 * This enables linking simulation components to purchasable real-world parts.
 */
export type RealWorldComponentData = {
  /** Manufacturer part number */
  partNumber?: string;
  /** Manufacturer name */
  manufacturer?: string;
  /** Datasheet URL */
  datasheetUrl?: string;
  /** Typical package types (e.g., 'DIP-8', 'SMD-0805', 'TO-220') */
  packages?: string[];
  /** Price range estimate */
  priceRange?: { min: number; max: number; currency: string };
  /** Common distributor links */
  distributors?: Array<{ name: string; url: string; sku?: string }>;
};

export type ComponentAction = {
  id: string;
  icon: string;
  label: string;
  action: "component" | "junction";
  builderType?: "battery" | "ac_source" | "resistor" | "capacitor" | "capacitor-ceramic" | "inductor" | "lamp" | "motor" | "speaker" | "diode" | "zener-diode" | "photodiode" | "led" | "thermistor" | "crystal" | "bjt" | "bjt-npn" | "bjt-pnp" | "darlington" | "mosfet" | "switch" | "fuse" | "potentiometer" | "opamp" | "transformer" | "ground" | "relay" | "voltage-regulator" | "flux-capacitor" | "continuum-transfunctioner" | "warp-drive" | "dilithium-crystal" | "nova-core";
  description?: string;
  /** Extended metadata for scalable component integration */
  metadata?: ComponentMetadata;
  /**
   * Preset property values applied when this card is added (e.g. a branded
   * real-world part: { voltage: 9 } for an Energizer 522, { resistance: 330 }
   * for a Vishay CRCW0603). Generic cards omit this and use builder defaults.
   */
  initialProperties?: Record<string, number | string>;
};

export type BuilderToolId = "select" | "wire" | "measure" | "junction";

export type WorkspaceMode =
  | "build"
  | "practice"
  | "troubleshoot"
  | "arena"
  | "learn"
  | "help"
  | "wire-guide"
  | "arcade"
  | "classroom"
  | "community"
  | "account"
  | "pricing"
  | "textbook"
  | "gallery"
  | "settings";

// One walkthrough only. "tutorial" used to be a second, text-only thing that
// called itself the Guided Tutorial; it is gone. The walkthrough is the guided
// tour (BuilderGuidedTour) and it is launched directly, not through a guide id.
export type GuideWorkflowId = "wire-guide";

export type LegacyModeState = {
  isWireMode: boolean;
  isRotateMode: boolean;
  isMeasureMode: boolean;
  currentFlowStyle: string;
  showPolarityIndicators: boolean;
  layoutMode: string;
  wireRoutingMode: string;
  showGrid: boolean;
  showLabels: boolean;
  labelVisibilityLevel?: number;
  gridBrightness: number;
  gridLineWidth: number;
  gridHue: number;
};

export type QuickAction = {
  id: string;
  label: string;
  description: string;
  kind: "tool" | "action";
  action: BuilderInvokeAction;
  data?: Record<string, unknown>;
  tool?: BuilderToolId;
};

export type HelpSection = {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

export type HelpLegendItem = {
  id: string;
  letter: string;
  label: string;
};

export type HelpModalView =
  | "overview"
  | "wire-guide"
  | "shortcuts"
  | "about";

export type HelpEntry = {
  id: string;
  label: string;
  description: string;
  view: HelpModalView;
};

export type PanelAction = {
  id: string;
  label: string;
  description: string;
  action: BuilderInvokeAction;
  data?: Record<string, unknown>;
};

export type SettingsItem = {
  id: string;
  label: string;
  action: BuilderInvokeAction;
  data?: Record<string, unknown>;
  getDescription: (
    state: LegacyModeState,
    helpers: { currentFlowLabel: string },
  ) => string;
  isActive?: (state: LegacyModeState) => boolean;
};

export type ArenaExportSummary = {
  sessionId: string;
  exportedAt: string;
  componentCount: number;
  wireCount: number;
  junctionCount: number;
  analysis?: {
    basic?: {
      voltage?: number;
      current?: number;
      resistance?: number;
      power?: number;
      topology?: string;
    };
    advanced?: {
      impedance?: number;
      netReactance?: number;
      phaseAngleDegrees?: number;
      totalResistance?: number;
      totalCapacitance?: number;
      totalInductance?: number;
      energyDelivered?: number;
      estimatedThermalRise?: number;
      frequencyHz?: number;
      temperatureC?: number;
    };
  };
  testVariables?: Record<string, unknown>;
  storage?: string;
  requestId?: string | null;
};

export type ArenaExportStatus = "idle" | "exporting" | "ready" | "error";

export type BuilderLogoSettings = {
  speed: number;
  travelX: number;
  travelY: number;
  bounce: number;
  opacity: number;
  isVisible: boolean;
};

export type LogoNumericSettingKey =
  | "speed"
  | "travelX"
  | "travelY"
  | "bounce"
  | "opacity";

export type PracticeScenario = {
  id: string;
  label: string;
  question: string;
  description: string;
  preset: string;
  problemId?: string;
};

export type PracticeWorksheetStatus = {
  problemId: string;
  complete: boolean;
};
