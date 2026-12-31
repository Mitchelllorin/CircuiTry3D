import { familyDefaults, familyThermal, resolveFamily } from "./fuse";
import { AMBIENT_C } from "./stressTest";
import { findCatalogComponent } from "./catalogData";
import type {
  ArenaBattleAgent,
  ArenaComponentRatings,
  ArenaSessionPayload,
  ArenaSourceComponent,
} from "./types";

const ARENA_ACCENTS = ["#60a5fa", "#f97316", "#38bdf8", "#fb923c", "#22d3ee", "#fdba74"];

const TYPE_ALIASES: Record<string, string> = {
  "capacitor-ceramic": "capacitor-ceramic",
  bjt: "transistor-bjt-npn",
  transistor: "transistor-bjt-npn",
  // The 3D library names its transistors by package family. Without these a
  // MOSFET on the bench fell back to the resistor model (seen in Part vs part,
  // Dec 31 2026), and so did a Darlington, an IC and a regulator.
  mosfet: "transistor-mosfet",
  "bjt-npn": "transistor-bjt-npn",
  "bjt-pnp": "transistor-bjt-pnp",
  darlington: "darlington-pair",
  ic: "ic-dip8",
  voltage_regulator: "voltage-regulator",
  zener_diode: "zener-diode",
  diode: "diode",
  led: "led",
  resistor: "resistor",
  capacitor: "capacitor",
  inductor: "inductor",
  battery: "battery",
  fuse: "fuse",
  lamp: "lamp",
  switch: "switch",
  potentiometer: "potentiometer",
};

/** The characteristic failure mode each family is being tested against. */
const STRESS_SIGNATURE_BY_FAMILY: Record<string, string> = {
  resistor: "Thermal Overload",
  capacitor: "Dielectric Breakdown",
  led: "Junction Burnout",
  diode: "Forward Burnout",
  inductor: "Winding Burnout",
  battery: "Thermal Venting",
  fuse: "Element Melt",
  lamp: "Filament Burnout",
  mosfet: "Drain Burnout",
  bjt: "Collector Burnout",
  switch: "Contact Arcing",
  relay: "Contact Welding",
  // ── The rest of the families the engine can resolve ────────────────────────
  // Names taken from the engine's own mode table, not invented here: this
  // string is what the plate calls the test, so it has to be the same failure
  // F.U.S.E. reports when it trips. Every entry below was missing, and a
  // missing entry fell through to `generic` — a transformer being tested
  // against "Thermal Overload" and dying like nothing in particular.
  transformer: "Winding Insulation Breakdown",
  motor: "Winding Burnout",
  thermistor: "Permanent Resistance Drift",
  zener_diode: "Zener Punch-Through",
  opamp: "Output Stage Burnout",
  voltage_regulator: "Thermal Shutdown / Burnout",
  ic: "Thermal Die Failure",
  heatsink: "Thermal Saturation",
  crystal: "Crystal Drive Overdrive",
  wire: "Insulation Burnthrough",
  // The parts that are not on trial say so here, on the card, where every other
  // family names the failure it is being run against. A card reading "Thermal
  // Overload" over a warp core is the one thing this table must never print.
  flux: "No Failure Path Modelled",
  transfunctioner: "Transfunctioned (Unspecified)",
  warp: "Warp Field Integrity",
  dilithium: "Lattice Recrystallisation",
  nova: "Gravity Hold",
  generic: "Thermal Overload",
};

/**
 * Types the bench does not put on a rung.
 *
 * The battery IS the supply — it stands off the left of the board and what it
 * delivers is the volts fader. The switch IS the Battle button on the supply
 * panel. Neither is a part under test, so giving either a bay both invents an
 * empty-looking slot and, worse, scores a power source and a control as if they
 * were loads being stressed to failure.
 *
 * Importing the builder's showcase circuit (battery, resistor, lamp, switch) is
 * the common case, and it was producing four bays for two testable parts.
 */
const NON_TESTABLE_TYPES = new Set([
  "battery",
  "switch",
  "ground",
  "wire",
  "junction",
  "node",
  "source",
  "voltage-source",
  "vsource",
  "probe",
  "meter",
  "multimeter",
]);

/**
 * The bench when nothing has been imported from the builder.
 *
 * Named for WHAT THEY ARE. They used to be "Champion Resistor", "Pulse
 * Capacitor" and "Nova LED" — invented gladiator names from the arena's
 * fighting-game phase, and nobody can tell what any of them is. A part's name
 * is the only thing carrying its identity in the roster, the leaderboard and
 * the affiliate search, and an invented one carries nothing: you cannot look
 * it up, cannot buy it, and cannot tell whether it is the thing you are
 * holding. The value and the rating ARE the name of a passive component, which
 * is exactly how they are labelled in a shop, a datasheet and a parts drawer.
 */
const FALLBACK_COMPONENTS: ArenaSourceComponent[] = [
  {
    id: "fallback-resistor",
    name: "470 Ω · ¼ W resistor",
    type: "resistor",
    componentNumber: "R1",
    properties: { resistance: 470, voltage: 9, power: 0.5, powerRating: 0.25 },
  },
  {
    id: "fallback-capacitor",
    name: "470 µF · 25 V capacitor",
    type: "capacitor",
    componentNumber: "C1",
    properties: { capacitance: 0.00047, voltage: 16, current: 0.4, maxVoltage: 25 },
  },
  {
    id: "fallback-led",
    name: "5 mm LED · 20 mA",
    type: "led",
    componentNumber: "D1",
    properties: { forwardVoltage: 2.2, current: 0.015, maxCurrent: 0.02 },
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normaliseType(type?: string | null): string {
  const cleaned = type?.trim().toLowerCase() ?? "";
  if (!cleaned) {
    return "resistor";
  }
  return cleaned;
}

function toTitleCase(value: string): string {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(" ");
}

function readNumeric(
  properties: Record<string, unknown> | undefined,
  keys: string[],
): number | null {
  if (!properties) {
    return null;
  }

  for (const key of keys) {
    const rawValue = properties[key];
    if (typeof rawValue === "number" && Number.isFinite(rawValue)) {
      return rawValue;
    }
  }

  return null;
}

/**
 * Share of a part's datasheet limit it runs at before the bench pushes it.
 *
 * 50 % is the ordinary design derating (IPC-9592, the NASA/MIL parts derating
 * guides and most makers' application notes land between 50 % and 75 %), so
 * every part starts where a sensible circuit would run it, with its real
 * headroom in front of it. The ramp then has to cross a REAL limit of THAT
 * part to fail it: its own current, voltage, watts or temperature rating.
 */
const DESIGN_DERATING = 0.5;

/**
 * A resistor's maximum working voltage: the datasheet's figure when the card
 * has one, otherwise the usual one for its power rating. Kept in step with the
 * F.U.S.E. engine's `resistorMaxVolts`, which judges the flashover.
 */
function resistorMaxVolts(props: Record<string, unknown>): number {
  const declared = readNumeric(props, ["maxWorkingVoltage", "maxVoltage", "maxVoltageV"]);
  if (declared != null && declared > 0) return declared;
  const watts = readNumeric(props, ["powerRating"]) ?? 0.25;
  if (watts <= 0.063) return 50;
  if (watts <= 0.1) return 75;
  if (watts <= 0.125) return 150;
  if (watts <= 0.25) return 200;
  if (watts <= 0.5) return 300;
  return 500;
}

function positive(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * A capacitor's DC leakage current, A, at a working voltage.
 *
 * Aluminium electrolytic datasheets specify it as I = 0.01·C·V µA (C in µF)
 * or 3 µA, whichever is greater. A ceramic (MLCC) is specified by insulation
 * resistance instead, typically 500 Ω·F (500 MΩ·µF) capped at 10 GΩ, which
 * leaks nanoamps.
 */
export function capacitorLeakageAmps(
  capacitanceF: number,
  volts: number,
  ceramic: boolean,
): number {
  const microfarads = Math.max(capacitanceF, 0) * 1e6;
  if (ceramic) {
    const insulationOhms = Math.min(10e9, 500 / Math.max(capacitanceF, 1e-12));
    return volts / insulationOhms;
  }
  return Math.max(3e-6, 0.01 * microfarads * volts * 1e-6);
}

/**
 * Capacitance in farads. The catalogue stores farads (100e-6); a part placed
 * from the builder library arrives in microfarads (100). Nothing on the bench
 * is a farad-scale supercapacitor, so a figure above 1 is microfarads.
 */
function capacitanceFarads(value: number): number {
  return value > 1 ? value * 1e-6 : value;
}

function isCeramicCapacitor(
  component: ArenaSourceComponent,
  properties: Record<string, unknown>,
): boolean {
  const text = `${component.type ?? ""} ${component.name ?? ""} ${String(properties.dielectric ?? "")}`.toLowerCase();
  return /ceramic|mlcc|x7r|x5r|c0g|np0/.test(text);
}

/** Heat inside the part at a given E and I, W (see `deriveMetrics`). */
function heatAt(
  family: string,
  voltage: number,
  current: number,
  properties: Record<string, unknown>,
): number {
  const num = (keys: string[]) => positive(readNumeric(properties, keys));
  switch (family) {
    case "capacitor":
      return current * current * (num(["esr"]) ?? 0.1);
    case "voltage_regulator":
      return current * ((num(["dropoutVoltage"]) ?? 2) + 2);
    case "motor":
      return current * current * (num(["resistance"]) ?? 8);
    default:
      return voltage * current;
  }
}

/**
 * The part's normal operating point, from its own datasheet values.
 *
 * `power` is the heat dissipated INSIDE the part, which is what warms it: I²R
 * in a resistor, fuse, coil or switch; V·I across a diode or LED junction;
 * I²·ESR in a capacitor; (Vin − Vout)·I in a linear regulator. It is not the
 * power the part passes on to a load.
 *
 * It used to be one figure for every part: 6 V at 50 mA, 0.3 W. That put a
 * 20 mA LED over its rating before the switch was thrown, charged a capacitor
 * 0.3 W of heat it does not make, and ran a crystal at 300 times its drive
 * level.
 */
function deriveMetrics(
  component: ArenaSourceComponent,
  family: string,
  properties: Record<string, unknown>,
  ratings: ArenaComponentRatings,
  payload: ArenaSessionPayload | null,
): ArenaBattleAgent["metrics"] {
  const basic = payload?.analysis?.basic;
  const own = component.properties;
  const num = (keys: string[]) => positive(readNumeric(properties, keys));

  // Resistance the board's wiring solve uses for this branch. Unchanged: it
  // decides how the current is drawn through the bench, not how the part heats.
  const boardResistance =
    readNumeric(own, [
      "resistance",
      "internalResistance",
      "coilResistance",
      "onResistance",
      "offResistance",
    ]) ??
    (typeof basic?.resistance === "number" ? Math.max(basic.resistance / 2, 0.25) : null) ??
    12;

  // Heat the package can shed at 25 °C with the part at its own temperature
  // limit. A datasheet's watts figure is often given on an ideal heatsink, so
  // the operating point never exceeds what the bare package can actually lose.
  const packageWatts = (ratings.junctionLimitC - 25) / ratings.thermalResistanceCPerW;
  const deratedWatts =
    DESIGN_DERATING * Math.min(ratings.powerRating, packageWatts > 0 ? packageWatts : ratings.powerRating);
  const deratedAmps = Number.isFinite(ratings.maxCurrent)
    ? DESIGN_DERATING * ratings.maxCurrent
    : null;

  let voltage: number;
  let current: number;
  let power: number;
  let clampedVoltage = false;

  switch (family) {
    case "resistor": {
      // Half its watts, or half its working voltage, whichever comes first:
      // a high-value resistor reaches its voltage limit long before its power.
      const ohms = num(["resistance"]) ?? 100;
      const voltsLimit = resistorMaxVolts(properties);
      voltage = Math.min(Math.sqrt(deratedWatts * ohms), DESIGN_DERATING * voltsLimit);
      current = voltage / ohms;
      power = voltage * current;
      break;
    }
    case "thermistor":
    case "generic": {
      const ohms = num(["resistance"]) ?? 100;
      power = deratedWatts;
      current = Math.sqrt(power / ohms);
      voltage = current * ohms;
      break;
    }
    case "capacitor": {
      // Working voltage at half the rating. The bench is DC, and a charged
      // capacitor on DC passes only its leakage current: it blocks DC, which
      // is the whole point of one. It used to run at its AC ripple current,
      // as if the bench were an AC supply, which put a steady amp-scale bolt
      // through a part that carries microamps. On DC the heat is next to
      // nothing and what kills it is voltage: the dielectric breaks down.
      const maxV = num(["maxVoltage", "maxVoltageV"]) ?? 50;
      const esr = num(["esr"]) ?? 0.1;
      voltage = DESIGN_DERATING * maxV;
      // The datasheet's own leakage figure when the part states one.
      current =
        num(["leakageCurrent", "leakageCurrentA"]) ??
        capacitorLeakageAmps(
          capacitanceFarads(num(["capacitance"]) ?? 1e-6),
          voltage,
          isCeramicCapacitor(component, properties),
        );
      power = current * current * esr;
      break;
    }
    case "inductor": {
      const ohms = num(["dcResistance", "resistance"]) ?? 0.1;
      const isat = num(["saturationCurrentA", "ratedCurrentA", "maxCurrent"]);
      current = isat != null ? DESIGN_DERATING * isat : Math.sqrt(deratedWatts / ohms);
      power = current * current * ohms;
      voltage = current * ohms;
      break;
    }
    case "led":
    case "diode": {
      if (family === "diode" && normaliseType(component.type) === "photodiode") {
        // A photodiode works REVERSE-biased: the light makes a few tens of
        // microamps of photocurrent against the bias. It is a sensor, not a
        // rectifier, so it starts at half its reverse-voltage rating with a
        // photocurrent-sized current, and what kills it is pushing the bias
        // past that rating (reverse avalanche), not forward current.
        const maxV = Number.isFinite(ratings.maxVoltage) ? ratings.maxVoltage : 30;
        voltage = DESIGN_DERATING * maxV;
        current = 50e-6;
        power = voltage * current;
        break;
      }
      // The junction sets the voltage; the current is what the design chooses.
      voltage = num(["forwardVoltage"]) ?? (family === "led" ? 2 : 0.7);
      const amps = deratedAmps ?? (family === "led" ? 0.01 : 0.5);
      current = Math.min(amps, deratedWatts / voltage);
      power = voltage * current;
      clampedVoltage = true;
      break;
    }
    case "zener_diode": {
      voltage = num(["zenerVoltage"]) ?? 5.1;
      current = Math.min(deratedAmps ?? Number.POSITIVE_INFINITY, deratedWatts / voltage);
      power = voltage * current;
      clampedVoltage = true;
      break;
    }
    case "bjt":
    case "mosfet": {
      current = deratedAmps ?? 0.1;
      const rdsOn = family === "mosfet" ? num(["rds_on", "onResistance"]) : null;
      if (rdsOn != null) {
        // A switched MOSFET: fully on, so the heat is I²·Rds(on).
        power = Math.min(current * current * rdsOn, deratedWatts);
        current = Math.sqrt(power / rdsOn);
        voltage = current * rdsOn;
      } else {
        // A transistor in its linear region: Vce·Ic, kept inside BOTH halves of
        // its ratings (voltage and watts).
        const maxV = Number.isFinite(ratings.maxVoltage) ? ratings.maxVoltage : 30;
        voltage = Math.min(DESIGN_DERATING * maxV, deratedWatts / current);
        power = voltage * current;
      }
      break;
    }
    case "voltage_regulator": {
      // Linear regulator: it burns the difference between input and output.
      voltage = num(["outputVoltage"]) ?? 5;
      const headroom = (num(["dropoutVoltage"]) ?? 2) + 2;
      current = Math.min(deratedAmps ?? 0.5, deratedWatts / headroom);
      power = current * headroom;
      break;
    }
    case "opamp":
    case "ic": {
      // `supplyVoltage` on these cards is the maximum supply; run at half it.
      voltage = DESIGN_DERATING * (num(["supplyVoltage", "maxVoltage", "maxVoltageV"]) ?? 10);
      power = deratedWatts;
      current = power / voltage;
      break;
    }
    case "relay": {
      // A relay coil runs at its rated voltage; that is what it is wound for.
      voltage = num(["coilVoltage"]) ?? 5;
      const coilOhms = num(["coilResistance"]) ?? 72;
      current = voltage / coilOhms;
      power = voltage * current;
      break;
    }
    case "lamp": {
      voltage = num(["ratedVoltage"]) ?? 12;
      power = num(["ratedWatts"]) ?? 5;
      current = power / voltage;
      break;
    }
    case "motor": {
      voltage = num(["ratedVoltage"]) ?? 12;
      current = num(["ratedCurrentA"]) ?? 0.5;
      // Heat is the copper loss in the winding, not the mechanical output.
      power = current * current * (num(["resistance"]) ?? 8);
      break;
    }
    case "fuse": {
      const ohms = num(["resistance"]) ?? 0.02;
      current = DESIGN_DERATING * (num(["ratedCurrentA"]) ?? 1);
      power = current * current * ohms;
      voltage = current * ohms;
      break;
    }
    case "switch": {
      const ohms = num(["onResistance"]) ?? 0.05;
      current = deratedAmps ?? 1;
      power = current * current * ohms;
      voltage = current * ohms;
      break;
    }
    case "crystal": {
      // Drive level: crystals are specified in microwatts, not watts.
      const ohms = num(["seriesResistance", "esr"]) ?? 40;
      power = DESIGN_DERATING * (num(["maxDriveLevelW"]) ?? 0.001);
      current = Math.sqrt(power / ohms);
      voltage = current * ohms;
      break;
    }
    case "transformer": {
      // On a DC bench a transformer's primary is a coil of copper and nothing
      // more: there is no changing flux, so it transforms nothing and the
      // only voltage across it is its winding's I·R. It used to sit at its AC
      // primary voltage as if the bench were mains. It still carries its
      // rated primary current (VA / primary volts), and the winding heats by
      // I²R. A part's own primaryResistance is used when it states one;
      // otherwise the winding is sized from a small transformer's copper
      // loss, about 8 % of what it carries, so it heats exactly as before.
      const primaryVolts = num(["primaryVoltage", "ratedVoltage"]) ?? 12;
      const va = DESIGN_DERATING * ratings.powerRating;
      current = va / primaryVolts;
      const winding =
        positive(readNumeric(own, ["primaryResistance", "dcResistance"])) ??
        (current > 0 ? (0.08 * va) / (current * current) : 1);
      voltage = current * winding;
      power = current * current * winding;
      break;
    }
    case "wire": {
      current = DESIGN_DERATING * (num(["ampacityA"]) ?? 15);
      const ohms = num(["resistanceOhmPerMeter"]) ?? 0.0082;
      power = current * current * ohms;
      voltage = current * ohms;
      break;
    }
    case "heatsink": {
      power = deratedWatts;
      voltage = 0;
      current = 0;
      break;
    }
    default: {
      // Families with no electrical model of their own (and the easter eggs):
      // a modest resistive load inside the generic ratings.
      const ohms = num(["resistance"]) ?? 100;
      power = deratedWatts;
      current = Math.sqrt(power / ohms);
      voltage = current * ohms;
    }
  }

  // An operating point typed into the part editor ("Voltage across it",
  // "Current through it") is the user's experiment and wins as given, even
  // past the rating: "would it survive that?" is the question. The one
  // exception is a fuse card's `current`, which the workspace nameplate copies
  // from the RATING; starting a fuse at its rating is not an operating point.
  const userVoltage = positive(readNumeric(own, ["voltage"]));
  let userCurrent = positive(readNumeric(own, ["current"]));
  if (
    family === "fuse" &&
    userCurrent != null &&
    userCurrent === positive(readNumeric(own, ["ratedCurrentA"]))
  ) {
    userCurrent = null;
  }
  if (userVoltage != null || userCurrent != null) {
    if (userVoltage != null) {
      voltage = userVoltage;
    }
    const loadOhms = positive(readNumeric(own, ["resistance"]));
    if (userCurrent != null) {
      current = userCurrent;
    } else if (
      userVoltage != null &&
      loadOhms != null &&
      (family === "resistor" || family === "thermistor" || family === "generic")
    ) {
      // Ohm's law from the part's own resistance.
      current = userVoltage / loadOhms;
    }
    power = heatAt(family, voltage, current, properties);
  }

  return {
    voltage: Math.max(voltage, 0.001),
    // Floor at 1 nA, not 1 µA: a ceramic capacitor's DC leakage is a few
    // nanoamps, and the µA floor read it 200 times too high.
    current: Math.min(Math.max(current, 1e-9), 100),
    resistance: Math.max(boardResistance, 0.01),
    power: Math.max(power, 1e-7),
    ...(clampedVoltage ? { clampedVoltage: true } : {}),
  };
}

/** Pull real ratings from the merged F.U.S.E. profile + the part's own props. */
function deriveRatings(
  family: string,
  properties: Record<string, unknown>,
  catalogThermalResistance?: number,
  ownProperties?: Record<string, unknown>,
): ArenaComponentRatings {
  const thermal = familyThermal(family, properties);
  const statedPowerRating = readNumeric(properties, ["powerRating", "maxPower", "ratedWatts"]);
  const maxCurrent =
    readNumeric(properties, ["maxCurrent", "id_max", "ic_max", "ratedCurrentA", "maxDischargeCurrent"]) ??
    Number.POSITIVE_INFINITY;
  const maxVoltage =
    readNumeric(properties, ["maxVoltage", "maxVoltageV", "reverseVoltage", "vds_max", "vce_max"]) ??
    Number.POSITIVE_INFINITY;
  // The catalog's own package figure (junction or body to ambient, from the
  // datasheet) wins over the family's typical one: a 0402 chip resistor and a
  // ¼ W leaded one heat very differently on the same watts.
  // A value set on the part itself (the editor writes one) wins outright.
  const ownThermal = positive(readNumeric(ownProperties, ["thermalResistance"]));
  let thermalResistanceCPerW =
    positive(catalogThermalResistance) ?? readNumeric(properties, ["thermalResistance"]) ?? 60;
  // A figure under 10 °C/W on a MOSFET or regulator is junction-to-CASE: the
  // part bolted to an ideal heatsink. Nothing on the bench is bolted to
  // anything, so use the free-air TO-220 figure the same datasheets give
  // (IRF540N 62 °C/W, L78xx 50 °C/W).
  if (thermalResistanceCPerW < 10 && (family === "mosfet" || family === "voltage_regulator")) {
    thermalResistanceCPerW = positive(readNumeric(properties, ["thermalResistanceJA"])) ??
      (family === "mosfet" ? 62 : 50);
  }
  // Inductor datasheets give no °C/W: their rated current IS the current that
  // lifts the winding 40 °C. So the thermal resistance follows from it,
  // ΔT = I²·DCR·Rth, with saturation current standing in when no separate
  // heating current is listed.
  if (family === "inductor") {
    const ratedA = positive(
      readNumeric(properties, ["ratedCurrentA", "irms", "saturationCurrentA"]),
    );
    const dcr = positive(readNumeric(properties, ["dcResistance"]));
    if (ratedA != null && dcr != null) {
      thermalResistanceCPerW = 40 / (ratedA * ratedA * dcr);
    }
  }
  // Relay makers state coil temperature rise, not °C/W; about 50 °C at the
  // rated coil power is typical of the datasheets.
  if (family === "relay") {
    const coilV = positive(readNumeric(properties, ["coilVoltage"]));
    const coilR = positive(readNumeric(properties, ["coilResistance"]));
    const coilW =
      positive(readNumeric(properties, ["coilPower"])) ??
      (coilV != null && coilR != null ? (coilV * coilV) / coilR : null);
    if (coilW != null) {
      thermalResistanceCPerW = 50 / coilW;
    }
  }
  if (ownThermal != null) {
    thermalResistanceCPerW = ownThermal;
  }
  // A part whose datasheet gives no watts rating (a switch, a motor, a relay,
  // a capacitor) is limited by heat alone: the power that takes it from 25 °C
  // to its temperature limit. It used to be a flat 0.5 W, which put a motor's
  // ordinary 2 W of winding loss at "400 % of rated" before the switch was
  // thrown. A small NTC disc's 0.5 W is its own typical datasheet figure.
  const powerRating =
    statedPowerRating ??
    (family === "resistor"
      ? 0.25
      : family === "thermistor"
        ? 0.5
        : Math.max((thermal.junctionLimitC - 25) / Math.max(thermalResistanceCPerW, 0.1), 0.01));

  return {
    powerRating: Math.max(powerRating, 0.01),
    maxCurrent: maxCurrent > 0 ? maxCurrent : Number.POSITIVE_INFINITY,
    maxVoltage: maxVoltage > 0 ? maxVoltage : Number.POSITIVE_INFINITY,
    junctionLimitC: thermal.junctionLimitC,
    absoluteMaxTempC: thermal.absoluteMaxTempC,
    thermalResistanceCPerW: Math.max(thermalResistanceCPerW, 0.1),
  };
}

/** The most parts one bench can hold — the board turns each into a rung. */
export const ARENA_ROSTER_MAX = 6;

/**
 * A card from the app's component library, as a part on the bench.
 *
 * The library is the SAME one the workspace builds from
 * (`components/builder/componentLibrary`), which is the point: a part you can
 * build with and a part you can stress-test have to be the same part, or the
 * two surfaces drift and "add a MOSFET" means something different depending on
 * which screen you are standing on.
 *
 * Branded catalog cards already carry their datasheet values in
 * `initialProperties` (that is what `toWorkspaceProperties` produced), so a real
 * part arrives on the bench with its real ratings and F.U.S.E. tests it against
 * those rather than against a family default.
 */
export function arenaSourceFromLibrary(
  action: {
    id: string;
    label: string;
    builderType?: string;
    description?: string;
    initialProperties?: Record<string, number | string>;
  },
  index: number,
): ArenaSourceComponent {
  const catalogEntry = findCatalogComponent(action.id);
  return {
    // Unique per bench slot: the same library card can legitimately be tested
    // against itself (two of one resistor is a real experiment), and agents are
    // keyed by id everywhere downstream — a duplicate would make two rungs
    // share one selection, one nameplate and one failure.
    id: `${action.id}-${index}-${Math.random().toString(36).slice(2, 8)}`,
    name: action.label,
    type: action.builderType ?? catalogEntry?.type ?? "resistor",
    manufacturer:
      catalogEntry?.manufacturer ??
      (typeof action.initialProperties?.manufacturer === "string"
        ? action.initialProperties.manufacturer
        : null),
    // The ordering code travels with the part, exactly as it does into the
    // builder. Dropping it here left the arena's failure card naming a designator
    // ("F1") instead of a part anyone can look up ("Littelfuse 0218.250MXP").
    partNumber:
      catalogEntry?.partNumber ??
      (typeof action.initialProperties?.partNumber === "string"
        ? action.initialProperties.partNumber
        : undefined),
    properties: { ...(catalogEntry?.properties ?? {}), ...(action.initialProperties ?? {}) },
  };
}

/**
 * The parts a saved session puts on the bench, before they become agents.
 *
 * Split out from `buildArenaRoster` so the roster can be EDITED. The arena used
 * to be able to test only whatever the builder last had open: the roster was
 * derived from the session payload and nothing else, so "try a different
 * component" meant leaving the arena, building a circuit around that part, and
 * coming back. Handing the source list out lets the arena's own picker add and
 * swap parts without any of that.
 */
export function arenaSourcesFrom(
  payload: ArenaSessionPayload | null,
): ArenaSourceComponent[] {
  const payloadComponents =
    payload?.components
      ?.filter((component) => component && typeof component === "object")
      // Drop the supply and the controls before anything is counted, so the
      // roster length — which is what the 3D board turns into bays — only ever
      // reflects parts that are genuinely under test.
      .filter((component) => !NON_TESTABLE_TYPES.has(normaliseType(component.type))) ?? [];
  return payloadComponents.length >= 2
    ? payloadComponents.slice(0, ARENA_ROSTER_MAX)
    : FALLBACK_COMPONENTS;
}

export function buildArenaRoster(
  payload: ArenaSessionPayload | null,
): ArenaBattleAgent[] {
  return buildArenaAgents(arenaSourcesFrom(payload), payload);
}

/**
 * Turn an explicit list of parts into bench agents. Same work
 * `buildArenaRoster` always did; it just no longer insists on sourcing the list
 * from a saved session.
 */
export function buildArenaAgents(
  sourceComponents: ArenaSourceComponent[],
  payload: ArenaSessionPayload | null,
): ArenaBattleAgent[] {
  return sourceComponents.map((component, index, list) => {
    const componentType = normaliseType(component.type);
    const renderType = TYPE_ALIASES[componentType] ?? componentType;
    const ownProps = component.properties ?? {};
    const family = resolveFamily(componentType, ownProps);
    // Merge engine defaults under the part's own props so detectFailure always
    // has a rating to compare against, even for sparsely-specified imports.
    const properties: Record<string, unknown> = {
      ...familyDefaults(family),
      ...ownProps,
    };
    // Pull rated thresholds from catalog if available, then from component properties
    // Library parts carry a per-slot suffix on their id (`<catalog id>-<slot>-
    // <random>`, see arenaSourceFromLibrary), so the exact id alone never
    // matched and every bench part lost its catalog thresholds.
    const catalogEntry = component.id
      ? (findCatalogComponent(component.id) ??
        findCatalogComponent(component.id.replace(/-\d+-[a-z0-9]{1,8}$/, "")))
      : null;
    const ratings = deriveRatings(
      family,
      properties,
      catalogEntry?.ratedThresholds?.thermalResistanceCA,
      ownProps,
    );
    const metrics = deriveMetrics(component, family, properties, ratings, payload);
    // F.U.S.E. judges over-temperature against the same limit the card prints
    // ("188 °C / 150 °C rated"). Without this the engine fell back to its own
    // per-mode figure, so a switch could be printed as rated 200 °C and fail
    // at 155 °C.
    if (positive(readNumeric(properties, ["maxTempC"])) == null) {
      properties.maxTempC = ratings.junctionLimitC;
    }
    const ratedThresholds = catalogEntry?.ratedThresholds ?? {
      maxVoltageV: readNumeric(component.properties, ["maxVoltage", "vds_max", "vce_max", "reverseVoltage"]) ?? undefined,
      maxCurrentA: readNumeric(component.properties, ["maxCurrent", "ic_max", "id_max", "ratedCurrentA"]) ?? undefined,
      maxPowerW: readNumeric(component.properties, ["powerRating", "powerDissipation"]) ?? undefined,
      maxTempC: readNumeric(component.properties, ["maxTempC"]) ?? 125,
      minTempC: readNumeric(component.properties, ["minTempC"]) ?? -40,
      thermalResistanceCA: readNumeric(component.properties, ["thermalResistance"]) ?? undefined,
    };

    const manufacturer =
      catalogEntry?.manufacturer ??
      (typeof component.properties?.["manufacturer"] === "string"
        ? component.properties["manufacturer"]
        : null);

    return {
      id: component.id ?? `arena-agent-${index + 1}`,
      name: component.name?.trim() || `${toTitleCase(componentType)} ${index + 1}`,
      manufacturer,
      componentType,
      renderType,
      family,
      stressSignature:
        STRESS_SIGNATURE_BY_FAMILY[family] ?? STRESS_SIGNATURE_BY_FAMILY.generic,
      accent: ARENA_ACCENTS[index % ARENA_ACCENTS.length] ?? "#60a5fa",
      spawnAngle: (Math.PI * 2 * index) / list.length,
      metrics,
      properties,
      ratings,
      componentNumber:
        component.componentNumber?.trim() || component.partNumber?.trim() || null,
      // The ordering code stays separate from the designator: a failure card
      // says "Littelfuse 0218.250MXP", and "F1" is not that part.
      partNumber: component.partNumber?.trim() || null,

      // fresh telemetry — a part starts the bench cool and intact
      integrity: 100,
      maxIntegrity: 100,
      severity: 0,
      tempC: AMBIENT_C,
      loadPercent: clamp(
        ratings.powerRating > 0 ? (metrics.power / ratings.powerRating) * 100 : 0,
        0,
        999,
      ),
      phase: "nominal",
      failureName: null,
      failureVisual: null,
      failureDescription: null,
      failureFamily: null,

      // accumulated metrics — reset at the start of every run
      peakTempC: AMBIENT_C,
      peakLoadPercent: 0,
      energyJ: 0,
      survivedLoad: 1,
      failedAtMs: null,
      failMode: undefined,
      shortHoldMs: undefined,
      failedAtLoad: null,
      score: 0,
      rank: 0,
      ratedThresholds,
    };
  });
}
