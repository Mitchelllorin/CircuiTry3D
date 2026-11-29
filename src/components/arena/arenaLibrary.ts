import { UNIFIED_COMPONENT_ACTIONS } from "../builder/componentLibrary";
import type { ComponentAction } from "../builder/types";
import {
  CATALOG_COMPONENTS,
  builderTypeFor,
  provenanceFor,
  toWorkspaceProperties,
  type CatalogComponent,
} from "../../data/componentCatalog";
import type { PickPart } from "./ramp-strip/PartPicker";

/**
 * EVERY COMPONENT IN THE ARENA (Mitchell, 28 Nov 2026).
 *
 * The Arena used to offer the workspace's library and nothing else, which left
 * out the 20 catalogue parts the 3D workspace cannot draw: the reference-only
 * entries (connectors, sensors, PPTCs, TVS diodes, varistors, a contactor, one
 * fuse) and the ICs. They are on the bench now too.
 *
 * None of those 20 has a failure path in F.U.S.E. — that is what
 * "reference-only" means, and the ICs have no family model — so they can be
 * picked and loaded, and they hold, and the card says so in plain words.
 * Nothing is invented for them: no limit, no failure, no stand-in figure.
 *
 * Ground and the junction are not components; they stay off the list.
 */

/** Set on a part with no failure path. detectFailure reads it and holds. */
export const ARENA_HOLDS_PROP = "arenaHolds";

const NOT_A_PART = new Set(["ground", "junction"]);

/** The parts with no failure path of their own, in the library. */
const EASTER_EGG_IDS = new Set([
  "flux-capacitor",
  "continuum-transfunctioner",
  "warp-drive",
  "dilithium-crystal",
]);

/**
 * The closest body the bench can draw for a family the workspace has no 3D
 * model of. This is only the shape on the board; the part keeps its own name,
 * maker and part number, and it holds whatever it looks like.
 */
const DRAW_AS: Record<string, string> = {
  ic: "opamp",
  esd_array: "opamp",
  sensor: "opamp",
  tvs: "diode",
  varistor: "capacitor-ceramic",
  pptc: "fuse",
  fuse: "fuse",
  connector: "relay",
  contactor: "relay",
};

function safeProps(part: CatalogComponent): Record<string, number> {
  try {
    return toWorkspaceProperties(part);
  } catch {
    return {};
  }
}

/** A catalogue part the workspace cannot place, as an Arena card that holds. */
function holdingAction(part: CatalogComponent): ComponentAction {
  return {
    id: part.id,
    icon: "🔩",
    label: part.name,
    action: "component",
    builderType: (DRAW_AS[part.type] ?? "resistor") as ComponentAction["builderType"],
    description: `${part.manufacturer} · ${part.spec}`,
    initialProperties: {
      ...safeProps(part),
      manufacturer: part.manufacturer,
      partNumber: part.partNumber ?? part.name,
      [ARENA_HOLDS_PROP]: 1,
    },
    metadata: {
      realWorld: {
        partNumber: part.partNumber ?? part.name,
        manufacturer: part.manufacturer,
        datasheetUrl: part.source?.url,
      },
    },
  } as ComponentAction;
}

/** Every card the Arena can put on the bench. */
export const ARENA_LIBRARY: ComponentAction[] = [
  ...UNIFIED_COMPONENT_ACTIONS.filter(
    (action) => action.action === "component" && !!action.builderType && !NOT_A_PART.has(action.id),
  ),
  ...CATALOG_COMPONENTS.filter((part) => !builderTypeFor(part)).map(holdingAction),
];

const BY_ID = new Map(ARENA_LIBRARY.map((action) => [action.id, action]));
const CATALOG_BY_ID = new Map(CATALOG_COMPONENTS.map((part) => [part.id, part]));

export function arenaActionById(id: string): ComponentAction | undefined {
  return BY_ID.get(id);
}

/** The library card a bench slot came from. Slot ids are `<card>-<n>-<rand>`. */
export function libraryIdOf(agentId: string | null | undefined): string | undefined {
  if (!agentId) return undefined;
  const id = agentId.replace(/-\d+-[a-z0-9]{1,8}$/, "");
  return BY_ID.has(id) ? id : undefined;
}

/** The picker's groups, in the order the trade reaches for them. */
export const ARENA_GROUPS = [
  "Fuses",
  "Resistors",
  "Capacitors",
  "Inductors and transformers",
  "Diodes",
  "LEDs",
  "Transistors",
  "ICs and regulators",
  "Switches and relays",
  "Surge protection",
  "Crystals",
  "Sensors",
  "Connectors",
  "Loads",
  "Batteries and sources",
  "Concept parts",
] as const;

const GROUP_OF: Record<string, (typeof ARENA_GROUPS)[number]> = {
  fuse: "Fuses",
  pptc: "Fuses",
  resistor: "Resistors",
  potentiometer: "Resistors",
  thermistor: "Resistors",
  capacitor: "Capacitors",
  "capacitor-ceramic": "Capacitors",
  inductor: "Inductors and transformers",
  transformer: "Inductors and transformers",
  diode: "Diodes",
  "zener-diode": "Diodes",
  photodiode: "Diodes",
  tvs: "Diodes",
  led: "LEDs",
  bjt: "Transistors",
  "bjt-npn": "Transistors",
  "bjt-pnp": "Transistors",
  darlington: "Transistors",
  mosfet: "Transistors",
  opamp: "ICs and regulators",
  ic: "ICs and regulators",
  voltage_regulator: "ICs and regulators",
  "voltage-regulator": "ICs and regulators",
  switch: "Switches and relays",
  relay: "Switches and relays",
  contactor: "Switches and relays",
  varistor: "Surge protection",
  esd_array: "Surge protection",
  crystal: "Crystals",
  sensor: "Sensors",
  connector: "Connectors",
  lamp: "Loads",
  motor: "Loads",
  speaker: "Loads",
  battery: "Batteries and sources",
  ac_source: "Batteries and sources",
};

export function arenaGroupOf(action: ComponentAction): string {
  if (EASTER_EGG_IDS.has(action.id)) return "Concept parts";
  const part = CATALOG_BY_ID.get(action.id);
  return GROUP_OF[part?.type ?? ""] ?? GROUP_OF[action.builderType ?? ""] ?? "Loads";
}

/** True when the part has no failure path: it can be picked, and it holds. */
export function arenaHolds(action: ComponentAction): boolean {
  return EASTER_EGG_IDS.has(action.id) || action.initialProperties?.[ARENA_HOLDS_PROP] === 1;
}

/** Every Arena card as a picker row: grouped, maker and part number on it. */
export const ARENA_PICK_PARTS: PickPart[] = ARENA_LIBRARY.map((action) => {
  const part = CATALOG_BY_ID.get(action.id);
  const holds = arenaHolds(action);
  return {
    id: action.id,
    label: action.label,
    group: arenaGroupOf(action),
    maker: part?.manufacturer,
    partNo: part?.partNumber && part.partNumber !== part.name ? part.partNumber : undefined,
    holds,
    // Whose numbers it runs on, said plainly: the maker's own page, typical
    // published values for that part, or the app's own figure for a generic card.
    note: holds
      ? undefined
      : part
        ? provenanceFor(part).sourceBacked
          ? "maker's figures"
          : "typical published figures"
        : "app's figures",
  };
}).sort(
  (a, b) =>
    ARENA_GROUPS.indexOf(a.group as (typeof ARENA_GROUPS)[number]) -
    ARENA_GROUPS.indexOf(b.group as (typeof ARENA_GROUPS)[number]),
);
