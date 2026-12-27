import type {
  ComponentAction,
  QuickAction,
  PanelAction,
  SettingsItem,
  HelpEntry,
  HelpLegendItem,
  PracticeScenario,
  BuilderLogoSettings,
} from "./types";
import {
  getLabelVisibilityDescription,
  resolveLabelVisibilityLevel,
} from "./labelVisibility";

// v2: bumped so the new near-transparent default opacity applies even for users
// who already had the old 25% default persisted to localStorage.
export const LOGO_SETTINGS_STORAGE_KEY = "builder:logo-motion:v2";

export const DEFAULT_LOGO_SETTINGS: BuilderLogoSettings = {
  speed: 28,
  travelX: 70,
  travelY: 55,
  bounce: 28,
  // Almost fully see-through by default — it's a watermark, not a billboard.
  opacity: 8,
  isVisible: true,
};

/**
 * Schematic symbol identifiers following ANSI/IEEE standards.
 * These map to schematic symbol images when available.
 * The infrastructure is ready for real-world component integration.
 */
export const SCHEMATIC_SYMBOLS = {
  BATTERY: "ANSI_BATTERY",
  AC_SOURCE: "ANSI_AC_SOURCE",
  RESISTOR: "ANSI_RESISTOR",
  CAPACITOR: "ANSI_CAPACITOR",
  CAPACITOR_CERAMIC: "ANSI_CAPACITOR_CERAMIC",
  INDUCTOR: "ANSI_INDUCTOR",
  DIODE: "ANSI_DIODE",
  ZENER_DIODE: "ANSI_ZENER_DIODE",
  PHOTODIODE: "ANSI_PHOTODIODE",
  LED: "ANSI_LED",
  BJT_NPN: "ANSI_BJT_NPN",
  BJT_PNP: "ANSI_BJT_PNP",
  MOSFET: "ANSI_MOSFET",
  SWITCH: "ANSI_SWITCH",
  FUSE: "ANSI_FUSE",
  POTENTIOMETER: "ANSI_POTENTIOMETER",
  LAMP: "ANSI_LAMP",
  MOTOR: "ANSI_MOTOR",
  SPEAKER: "ANSI_SPEAKER",
  OPAMP: "ANSI_OPAMP",
  TRANSFORMER: "ANSI_TRANSFORMER",
  THERMISTOR: "ANSI_THERMISTOR",
  CRYSTAL: "ANSI_CRYSTAL",
  GROUND: "ANSI_GROUND",
  JUNCTION: "ANSI_JUNCTION",
  RELAY: "ANSI_RELAY",
  VOLTAGE_REGULATOR: "ANSI_VOLTAGE_REGULATOR",
  FLUX_CAPACITOR: "ANSI_FLUX_CAPACITOR",
  CONTINUUM_TRANSFUNCTIONER: "ANSI_CONTINUUM_TRANSFUNCTIONER",
  WARP_DRIVE: "ANSI_WARP_DRIVE",
  DILITHIUM_CRYSTAL: "ANSI_DILITHIUM_CRYSTAL",
  NOVA_CORE: "ANSI_NOVA_CORE",
} as const;

export const COMPONENT_ACTIONS: ComponentAction[] = [
  {
    id: "battery",
    icon: "─|├─",
    label: "Battery",
    action: "component",
    builderType: "battery",
    description: "Power source - drives current through the circuit",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.BATTERY,
      symbolText: "─|├─",
      symbolDesc: "DC V",
      symbolUnit: "V",
      symbolRef: "V1",
      category: "power",
      educationalTags: ["voltage-source", "dc-power", "energy-storage"],
    },
  },
  {
    id: "ac_source",
    icon: "─(~)─",
    label: "AC Source",
    action: "component",
    builderType: "ac_source",
    description: "AC power source - alternating current supply",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.AC_SOURCE,
      symbolText: "─(~)─",
      symbolDesc: "AC V",
      symbolUnit: "VAC",
      symbolRef: "V1",
      category: "power",
      educationalTags: ["ac-power", "alternating-current", "mains"],
    },
  },
  {
    id: "resistor",
    icon: "─/\\/\\/─",
    label: "Resistor",
    action: "component",
    builderType: "resistor",
    description: "Resistor - controls current flow and voltage drop",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.RESISTOR,
      symbolText: "─/\\/\\/─",
      symbolDesc: "Ohms",
      symbolUnit: "Ω",
      symbolRef: "R1",
      category: "passive",
      educationalTags: ["resistance", "ohms-law", "voltage-divider"],
    },
  },
  {
    id: "capacitor",
    icon: "─||─",
    label: "Capacitor",
    action: "component",
    builderType: "capacitor",
    description: "Capacitor - stores electrical energy temporarily",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.CAPACITOR,
      symbolText: "─||─",
      symbolDesc: "Farad",
      symbolUnit: "F",
      symbolRef: "C1",
      category: "passive",
      educationalTags: ["capacitance", "energy-storage", "filtering"],
    },
  },
  {
    id: "capacitor-ceramic",
    icon: "─| |─",
    label: "Ceramic Capacitor",
    action: "component",
    builderType: "capacitor-ceramic",
    description: "Ceramic capacitor - non-polarized, small-value coupling/decoupling",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.CAPACITOR_CERAMIC,
      symbolText: "─| |─",
      symbolDesc: "pF/nF",
      symbolUnit: "F",
      symbolRef: "C1",
      category: "passive",
      educationalTags: ["decoupling", "coupling", "filtering"],
    },
  },
  {
    id: "inductor",
    icon: "─⌇⌇⌇─",
    label: "Inductor",
    action: "component",
    builderType: "inductor",
    description: "Inductor - stores energy in magnetic field",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.INDUCTOR,
      symbolText: "─⌇⌇⌇─",
      symbolDesc: "Henry",
      symbolUnit: "H",
      symbolRef: "L1",
      category: "passive",
      educationalTags: ["inductance", "magnetic-field", "coil"],
    },
  },
  {
    id: "flux-capacitor",
    icon: "─◁⚡▷─",
    label: "Flux Capacitor",
    action: "component",
    builderType: "flux-capacitor",
    description: "Flux Capacitor - the time-circuit core, output measured in jigawatts (1.21 GW)",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.FLUX_CAPACITOR,
      symbolText: "─◁⚡▷─",
      symbolDesc: "Jigawatts",
      symbolUnit: "GW",
      symbolRef: "FC1",
      category: "power",
      educationalTags: ["flux", "time-circuits", "jigawatts", "energy-storage"],
    },
  },
  // ── The rest of the shelf's easter eggs ───────────────────────────────────
  // Same reasoning as the flux capacitor above: a component nobody recognises
  // is a component nobody places, and each of these is a shape people have
  // known for decades. They behave like the flux capacitor on the bench too —
  // no failure path exists for any of them (see EASTER_EGGS in fuse.ts).
  {
    id: "continuum-transfunctioner",
    icon: "─?◈?─",
    label: "Continuum Transfunctioner",
    action: "component",
    builderType: "continuum-transfunctioner",
    description:
      "Continuum Transfunctioner - it transfunctions. The mystery of this part is exceeded only by its power.",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.CONTINUUM_TRANSFUNCTIONER,
      symbolText: "─?◈?─",
      symbolDesc: "Transfunction",
      symbolUnit: "?",
      symbolRef: "CT1",
      category: "power",
      educationalTags: ["transfunction", "continuum", "unknown"],
    },
  },
  {
    id: "warp-drive",
    icon: "─≫◉≫─",
    label: "Warp Drive",
    action: "component",
    builderType: "warp-drive",
    description: "Warp Drive - nacelle pair and field grilles; output measured in warp factors",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.WARP_DRIVE,
      symbolText: "─≫◉≫─",
      symbolDesc: "Warp Field",
      symbolUnit: "WF",
      symbolRef: "WD1",
      category: "power",
      educationalTags: ["warp", "nacelle", "field-coil"],
    },
  },
  {
    id: "dilithium-crystal",
    icon: "─◇◇◇─",
    label: "Dilithium Crystal",
    action: "component",
    builderType: "dilithium-crystal",
    description: "Dilithium Crystal - regulates the matter/antimatter reaction; recrystallises under load",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.DILITHIUM_CRYSTAL,
      symbolText: "─◇◇◇─",
      symbolDesc: "Dilithium",
      symbolUnit: "Ct",
      symbolRef: "DL1",
      category: "power",
      educationalTags: ["dilithium", "crystal", "lattice"],
    },
  },
  {
    id: "nova-core",
    icon: "─(✹)─",
    label: "Nova Core",
    action: "component",
    builderType: "nova-core",
    description: "Nova Core - a pocket star in gyroscope rings; tap it on the board to see its gravity",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.NOVA_CORE,
      symbolText: "─(✹)─",
      symbolDesc: "Nova",
      symbolUnit: "Ct",
      symbolRef: "NV1",
      category: "power",
      educationalTags: ["nova", "star", "gravity"],
    },
  },
  {
    id: "diode",
    icon: "─▷|─",
    label: "Diode",
    action: "component",
    builderType: "diode",
    description: "Diode - one-way current flow control",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.DIODE,
      symbolText: "─▷|─",
      symbolDesc: "1-way",
      symbolUnit: "A",
      symbolRef: "D1",
      category: "semiconductor",
      educationalTags: ["rectifier", "forward-bias", "reverse-bias"],
    },
  },
  {
    id: "zener-diode",
    icon: "─▷|⟂─",
    label: "Zener Diode",
    action: "component",
    builderType: "zener-diode",
    description: "Zener diode - reverse-breakdown voltage reference/regulation",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.ZENER_DIODE,
      symbolText: "─▷|⟂─",
      symbolDesc: "Vz",
      symbolUnit: "V",
      symbolRef: "DZ1",
      category: "semiconductor",
      educationalTags: ["zener", "regulation", "breakdown"],
    },
  },
  {
    id: "photodiode",
    icon: "⇢─▷|─⇠",
    label: "Photodiode",
    action: "component",
    builderType: "photodiode",
    description: "Photodiode - light sensor diode (reverse biased in many circuits)",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.PHOTODIODE,
      symbolText: "⇢─▷|─",
      symbolDesc: "Light",
      symbolUnit: "A",
      symbolRef: "PD1",
      category: "sensor",
      educationalTags: ["sensor", "light", "photodiode"],
    },
  },
  {
    id: "led",
    icon: "─▷|→",
    label: "LED",
    action: "component",
    builderType: "led",
    description: "LED - light emitting diode indicator",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.LED,
      symbolText: "─▷|→",
      symbolDesc: "Light",
      symbolUnit: "mA",
      symbolRef: "LED1",
      category: "semiconductor",
      educationalTags: ["light-emitter", "indicator", "photonics"],
    },
  },
  {
    id: "thermistor",
    icon: "─/\\/\\─°",
    label: "Thermistor",
    action: "component",
    builderType: "thermistor",
    description: "Thermistor - temperature-dependent resistor (NTC/PTC)",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.THERMISTOR,
      symbolText: "─/\\/\\─°",
      symbolDesc: "Temp",
      symbolUnit: "Ω",
      symbolRef: "RT1",
      category: "sensor",
      educationalTags: ["sensor", "temperature", "resistance"],
    },
  },
  {
    id: "crystal",
    icon: "─▯─",
    label: "Crystal",
    action: "component",
    builderType: "crystal",
    description: "Crystal resonator - timing reference for oscillators",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.CRYSTAL,
      symbolText: "─▯─",
      symbolDesc: "Hz",
      symbolUnit: "Hz",
      symbolRef: "Y1",
      category: "passive",
      educationalTags: ["timing", "oscillator", "frequency"],
    },
  },
  {
    id: "bjt",
    icon: "─⧫─",
    label: "BJT",
    action: "component",
    builderType: "bjt",
    description: "Transistor - amplification and switching control",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.BJT_NPN,
      symbolText: "─⧫─",
      symbolDesc: "Amp",
      symbolUnit: "hFE",
      symbolRef: "Q1",
      category: "semiconductor",
      educationalTags: ["transistor", "amplifier", "switch"],
    },
  },
  {
    id: "bjt-npn",
    icon: "─⧫→",
    label: "NPN Transistor",
    action: "component",
    builderType: "bjt-npn",
    description:
      "NPN transistor - current flows collector to emitter when base is positive",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.BJT_NPN,
      symbolText: "─⧫→",
      symbolDesc: "NPN",
      symbolUnit: "hFE",
      symbolRef: "Q1",
      category: "semiconductor",
      educationalTags: ["npn", "transistor", "current-gain"],
    },
  },
  {
    id: "bjt-pnp",
    icon: "─⧫←",
    label: "PNP Transistor",
    action: "component",
    builderType: "bjt-pnp",
    description:
      "PNP transistor - current flows emitter to collector when base is negative",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.BJT_PNP,
      symbolText: "─⧫←",
      symbolDesc: "PNP",
      symbolUnit: "hFE",
      symbolRef: "Q1",
      category: "semiconductor",
      educationalTags: ["pnp", "transistor", "current-gain"],
    },
  },
  {
    id: "darlington",
    icon: "─⧫⧫─",
    label: "Darlington Pair",
    action: "component",
    builderType: "darlington",
    description:
      "Darlington pair - high-gain transistor configuration (beta squared)",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.BJT_NPN,
      symbolText: "─⧫⧫─",
      symbolDesc: "Hi-β",
      symbolUnit: "hFE²",
      symbolRef: "Q1",
      category: "semiconductor",
      educationalTags: ["darlington", "high-gain", "compound-transistor"],
    },
  },
  {
    id: "mosfet",
    icon: "─⫞|─",
    label: "MOSFET",
    action: "component",
    builderType: "mosfet",
    description: "MOSFET - power switching transistor",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.MOSFET,
      symbolText: "─⫞|─",
      symbolDesc: "FET",
      symbolUnit: "Rds",
      symbolRef: "M1",
      category: "semiconductor",
      educationalTags: ["mosfet", "power-switch", "voltage-controlled"],
    },
  },
  {
    id: "switch",
    icon: "─o/o─",
    label: "Switch",
    action: "component",
    builderType: "switch",
    description: "Switch - open/close circuit path on demand",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.SWITCH,
      symbolText: "─o/o─",
      symbolDesc: "SPST",
      symbolUnit: "NC/NO",
      symbolRef: "S1",
      category: "electromechanical",
      educationalTags: ["control", "on-off", "manual"],
    },
  },
  {
    id: "fuse",
    icon: "─◇─",
    label: "Fuse",
    action: "component",
    builderType: "fuse",
    description: "Fuse - overcurrent protection device",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.FUSE,
      symbolText: "─◇─",
      symbolDesc: "OCP",
      symbolUnit: "A",
      symbolRef: "F1",
      category: "electromechanical",
      educationalTags: ["protection", "safety", "overcurrent"],
    },
  },
  {
    id: "potentiometer",
    icon: "─/↕/─",
    label: "Potentiometer",
    action: "component",
    builderType: "potentiometer",
    description: "Variable resistor - adjustable resistance",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.POTENTIOMETER,
      symbolText: "─/↕/─",
      symbolDesc: "Var-R",
      symbolUnit: "Ω",
      symbolRef: "RV1",
      category: "passive",
      educationalTags: ["variable-resistor", "adjustment", "volume-control"],
    },
  },
  {
    id: "lamp",
    icon: "─⊗─",
    label: "Lamp",
    action: "component",
    builderType: "lamp",
    description: "Lamp - visual load indicator with glow effect",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.LAMP,
      symbolText: "─⊗─",
      symbolDesc: "Load",
      symbolUnit: "W",
      symbolRef: "LP1",
      category: "electromechanical",
      educationalTags: ["load", "indicator", "incandescent"],
    },
  },
  {
    id: "motor",
    icon: "─(M)─",
    label: "Motor",
    action: "component",
    builderType: "motor",
    description: "Motor - DC motor with rotating armature",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.MOTOR,
      symbolText: "─(M)─",
      symbolDesc: "DC",
      symbolUnit: "RPM",
      symbolRef: "M1",
      category: "electromechanical",
      educationalTags: ["actuator", "dc-motor", "mechanical-output"],
    },
  },
  {
    id: "speaker",
    icon: "─◁)))",
    label: "Speaker",
    action: "component",
    builderType: "speaker",
    description: "Speaker - audio output device or buzzer",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.SPEAKER,
      symbolText: "─◁)))",
      symbolDesc: "Audio",
      symbolUnit: "Ω",
      symbolRef: "SP1",
      category: "electromechanical",
      educationalTags: ["audio", "transducer", "output"],
    },
  },
  {
    id: "opamp",
    icon: "─▷─",
    label: "Op-Amp",
    action: "component",
    builderType: "opamp",
    description: "Op-amp - operational amplifier for analog circuits",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.OPAMP,
      symbolText: "─▷─",
      symbolDesc: "Amp",
      symbolUnit: "Av",
      symbolRef: "U1",
      category: "integrated",
      educationalTags: ["amplifier", "analog", "signal-processing"],
    },
  },
  {
    id: "transformer",
    icon: "⌇||⌇",
    label: "Transformer",
    action: "component",
    builderType: "transformer",
    description: "Transformer - voltage step-up/step-down isolation",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.TRANSFORMER,
      symbolText: "⌇||⌇",
      symbolDesc: "Xfmr",
      symbolUnit: "Ratio",
      symbolRef: "T1",
      category: "passive",
      educationalTags: ["isolation", "voltage-conversion", "coupling"],
    },
  },
  {
    id: "ground",
    icon: "─┴─",
    label: "Ground",
    action: "component",
    builderType: "ground",
    description: "Ground reference - circuit return path",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.GROUND,
      symbolText: "─┴─",
      symbolDesc: "Ref",
      symbolUnit: "0V",
      symbolRef: "GND",
      category: "connector",
      educationalTags: ["reference", "return-path", "common"],
    },
  },
  {
    id: "relay",
    icon: "─[⌁]─",
    label: "Relay",
    action: "component",
    builderType: "relay",
    description: "Electromagnetic switch — coil energizes to open or close contacts",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.RELAY,
      symbolText: "─[⌁]─",
      symbolDesc: "SPDT",
      symbolUnit: "V",
      symbolRef: "K1",
      category: "electromechanical",
      educationalTags: ["switch", "coil", "isolation", "electromagnetic"],
    },
  },
  {
    id: "voltage-regulator",
    icon: "─[REG]─",
    label: "Voltage Reg.",
    action: "component",
    builderType: "voltage-regulator",
    description: "Three-terminal IC regulator — fixed output voltage from varying input",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.VOLTAGE_REGULATOR,
      symbolText: "─[REG]─",
      symbolDesc: "Vout",
      symbolUnit: "V",
      symbolRef: "U1",
      category: "integrated",
      educationalTags: ["regulation", "power-supply", "ldo", "linear"],
    },
  },
  {
    id: "junction",
    icon: "─●─",
    label: "Junction",
    action: "junction",
    description: "Junction ─●─ — Drop anywhere on a wire to branch it. Essential for parallel circuits. Press J to add. (KCL: ΣI_in = ΣI_out)",
    metadata: {
      schematicSymbol: SCHEMATIC_SYMBOLS.JUNCTION,
      symbolText: "─●─",
      symbolDesc: "Node",
      symbolUnit: "I∑",
      symbolRef: "J1",
      category: "connector",
      educationalTags: ["node", "connection", "branch"],
    },
  },
];

/**
 * Phase-1 feature flag: replace the left component library 2-column bento
 * grid with the compact rapid-scroller menu.
 * Set to false to restore the legacy grid layout as a rollback option.
 */
export const ENABLE_SCROLLER_MENU = true;

/**
 * The components shown in the always-visible quick-add row of the action bar.
 * A Wire-mode toggle button is appended separately in the JSX.
 *
 * Battery, Resistor and Junction were dropped from this row — every one of them
 * is still reachable in the component Library drawer — though be honest about
 * the cost: that drawer is a film-reel scroller, so it is TWO taps (scroll the
 * part into the centre bezel, then add it), not one. Junction also keeps its J
 * shortcut and its split-a-wire behaviour. The row is a shortcut strip,
 * not a second library, and the space it was spending is worth more to the
 * circuit than to a duplicate of the drawer below it.
 */
export const QUICK_ADD_COMPONENTS: ComponentAction[] = (
  ["led", "switch"] as const
).flatMap((id) => {
  const found = COMPONENT_ACTIONS.find((c) => c.id === id);
  return found ? [found] : [];
});

export const QUICK_ACTIONS: QuickAction[] = [
  {
    id: "select",
    label: "Select Tool",
    description: "Tap components to edit",
    kind: "tool",
    action: "set-tool",
    data: { tool: "select" },
    tool: "select",
  },
  {
    id: "measure",
    label: "Measure",
    description: "Check distances and alignment",
    kind: "tool",
    action: "set-tool",
    data: { tool: "measure" },
    tool: "measure",
  },
  {
    id: "clear",
    label: "Clear Workspace",
    description: "Remove all components, wires, and analysis data",
    kind: "action",
    action: "clear-workspace",
  },
  {
    id: "simulate",
    label: "Run Simulation",
    description: "Preview circuit behaviour",
    kind: "action",
    action: "run-simulation",
  },
];

export const WIRE_TOOL_ACTIONS: PanelAction[] = [
  {
    id: "wire-mode",
    label: "Wire Mode",
    description:
      "Switch into wiring mode to pick freeform, Manhattan (90-deg), square outside, offset, arc, simple, perimeter, A* auto-routing, diagonal (45°), stepped (staircase), or S-Curve paths.",
    action: "toggle-wire-mode",
  },
  {
    id: "cycle-routing",
    label: "Cycle Wire Routing",
    description:
      "Switch between freeform, Manhattan 90-deg, square outside, offset, arc, simple, perimeter, A*, diagonal, stepped, and S-Curve routing modes.",
    action: "cycle-wire-routing",
  },
  {
    id: "rotate-mode",
    label: "Rotate Mode",
    description: "Rotate the active component to align with your build.",
    action: "toggle-rotate-mode",
  },
  {
    id: "junction",
    label: "Add Junction",
    description: "Junction ─●─ — Drop anywhere on a wire to branch it. Essential for parallel circuits. Press J to add. (KCL: ΣI_in = ΣI_out)",
    action: "add-junction",
  },
  {
    id: "auto-arrange",
    label: "Auto Arrange",
    description: "Let CircuiTry tidy the layout while preserving connections.",
    action: "auto-arrange",
  },
];

export const CURRENT_MODE_ACTIONS: PanelAction[] = [
  {
    id: "flow-style",
    label: "Toggle Current Flow",
    description: "Swap between electron cloud and conventional current views.",
    action: "toggle-current-flow",
  },
  {
    id: "polarity",
    label: "Polarity Indicators",
    description: "Show or hide polarity markers on applicable components.",
    action: "toggle-polarity",
  },
  {
    id: "layout-mode",
    label: "Cycle Layout Mode",
    description: "Step through free, square, and linear auto-layout modes.",
    action: "cycle-layout",
  },
  {
    id: "measurement-tools",
    label: "Measurement Tools",
    description: "Open the multimeter and oscilloscope tools.",
    action: "open-measurement-tools",
  },
];

export const VIEW_CONTROL_ACTIONS: PanelAction[] = [
  {
    id: "reset-camera",
    label: "Reset Camera",
    description: "Return the camera to the default framing and distance.",
    action: "reset-camera",
  },
  {
    id: "fit-screen",
    label: "Fit to Screen",
    description: "Frame the full circuit within the active viewport.",
    action: "fit-screen",
  },
  {
    id: "toggle-grid",
    label: "Toggle Grid",
    description: "Show or hide the design grid for precise placement.",
    action: "toggle-grid",
  },
  {
    id: "toggle-labels",
    label: "Toggle Labels",
    description: "Display or conceal component reference labels.",
    action: "toggle-labels",
  },
];

// "Logo Motion" used to lead this list — speed / travel / bounce / opacity
// sliders for the drifting logo watermark. That watermark is gone (it was a
// second live WebGL canvas over the workspace), so the whole settings entry
// steered nothing. Removed with it.
export const SETTINGS_ITEMS: SettingsItem[] = [
  {
    id: "workspace-skins",
    label: "Workspace Skin",
    action: "open-workspace-skins",
    getDescription: () => "Choose a skin or import your own background",
    isActive: () => false,
  },
  {
    id: "flow-visualisation",
    label: "Flow Visualisation",
    action: "toggle-current-flow",
    getDescription: (_state, { currentFlowLabel }) =>
      `${currentFlowLabel} visualisation active`,
    isActive: (state) => state.currentFlowStyle === "solid",
  },
  {
    id: "polarity-markers",
    label: "Polarity Markers",
    action: "toggle-polarity",
    getDescription: (state) =>
      state.showPolarityIndicators
        ? "Polarity markers visible"
        : "Polarity markers hidden",
    isActive: (state) => state.showPolarityIndicators,
  },
  {
    id: "design-grid",
    label: "Design Grid",
    action: "toggle-grid",
    getDescription: (state) =>
      state.showGrid ? "Grid visible" : "Grid hidden",
    isActive: (state) => state.showGrid,
  },
  {
    id: "component-labels",
    label: "Component Labels",
    action: "toggle-labels",
    getDescription: (state) =>
      getLabelVisibilityDescription(resolveLabelVisibilityLevel(state)),
    isActive: (state) => resolveLabelVisibilityLevel(state) > 0,
  },
];

export const PRACTICE_SCENARIOS: PracticeScenario[] = [
  {
    id: "series-basic",
    label: "Series Circuit",
    question: "Series circuit: solve for total current (I_T).",
    description:
      "Log W.I.R.E. values, add the resistances, pick I = E / R_T, then confirm with KVL.",
    preset: "series_basic",
    problemId: "series-square-01",
  },
  {
    id: "parallel-basic",
    label: "Parallel Circuit",
    question: "Parallel bus: find equivalent resistance and branch currents.",
    description:
      "Use W.I.R.E. to capture knowns, compute R_T with reciprocals, and check KCL/KVL compliance.",
    preset: "parallel_basic",
    problemId: "parallel-square-02",
  },
  {
    id: "mixed-circuit",
    label: "Mixed Circuit",
    question: "Series-parallel combo: reduce and solve the ladder.",
    description:
      "Collapse branches with W.I.R.E., select the right Ohm's Law form, and verify against Kirchhoff.",
    preset: "mixed_circuit",
    problemId: "combo-square-03",
  },
  {
    id: "combo-challenge",
    label: "Combo Challenge",
    question: "Multi-branch combo: determine every unknown.",
    description:
      "Trace W.I.R.E. values, mix Ohm's Law identities, and enforce Kirchhoff on nested branches.",
    preset: "combination_advanced",
    problemId: "combo-square-03",
  },
];

export const PRACTICE_ACTIONS: PanelAction[] = [
  {
    id: "random-problem",
    label: "Random Practice Problem",
    description: "Generate a fresh practice challenge from the curated set.",
    action: "generate-practice",
  },
  {
    id: "practice-help",
    label: "Table Method Guide",
    description: "Open the W.I.R.E. table method worksheet and solving steps.",
    action: "practice-help",
  },
  {
    id: "open-arena",
    label: "Component Arena Sync",
    description:
      "Export the active build and open the Component Arena for testing.",
    action: "open-arena",
  },
];

export const WIRE_METRICS = [
  { id: "watts", letter: "W", label: "Watts", value: "0.0" },
  { id: "current", letter: "I", label: "Current", value: "0.00 A" },
  { id: "resistance", letter: "R", label: "Resistance", value: "0.0 Ohm" },
  { id: "voltage", letter: "E", label: "Voltage", value: "0.0 V" },
];

export const WIRE_LEGEND: HelpLegendItem[] = [
  { id: "watts", letter: "W", label: "Watts — Power" },
  { id: "current", letter: "I", label: "Amps — Current" },
  { id: "resistance", letter: "R", label: "Ohms — Resistance" },
  { id: "voltage", letter: "E", label: "Volts — Voltage" },
];

export const HELP_ENTRIES: HelpEntry[] = [
  {
    id: "wire-guide",
    label: "W.I.R.E. Guide",
    description:
      "Break down Watts, Current, Resistance, and Voltage in detail.",
    view: "wire-guide",
  },
  {
    id: "shortcuts",
    label: "Keyboard Shortcuts",
    description:
      "Look up every keyboard, mouse, and touch shortcut in one place.",
    view: "shortcuts",
  },
  {
    id: "about",
    label: "About CircuiTry3D",
    description:
      "What CircuiTry3D is, how to reach us, and the rest of the 3D family.",
    view: "about",
  },
  {
    id: "help-center",
    label: "Help Center",
    description:
      "How to build a circuit, read it, and get around the workspace.",
    view: "overview",
  },
];
