import { describe, it, expect } from "vitest";

type Box = { min: number[]; max: number[] };
type Part = { id: string; type: string; name: string; tag: string; value?: string; box: Box };

// The browser files set a global when there is no CommonJS module to fill.
const pick = (m: any, name: string) => (m && m.partCallouts) || (m && m.getComponentComposition) ? m
  : (m?.default && Object.keys(m.default).length ? m.default : (globalThis as any)[name]);
const PD = pick(await import("../public/js/print-details.js"), "PrintDetails");
const CC = pick(await import("../public/js/component-compositions.js"), "ComponentCompositions");

const at = (x: number, z: number, w = 1): Box => ({ min: [x - w / 2, 0, z - 0.3], max: [x + w / 2, 0.6, z + 0.3] });
const board = (): Part[] => [
  { id: "b1", type: "battery", name: "Battery", tag: "B1", value: "9 V", box: at(-4, 0, 1.6) },
  { id: "r1", type: "resistor", name: "Resistor", tag: "R1", value: "1 kΩ", box: at(0, -3) },
  { id: "r2", type: "resistor", name: "Resistor", tag: "R2", value: "1 kΩ", box: at(1, -3) },
  { id: "r3", type: "resistor", name: "Resistor", tag: "R3", value: "1 kΩ", box: at(6, 3) },
  { id: "l1", type: "led", name: "LED", tag: "LED1", box: at(3, 0, 0.5) },
];

describe("CircuiTry3D print details", () => {
  it("numbers details six to a sheet", () => {
    expect(PD.sheetFor(1)).toBe("D1");
    expect(PD.sheetFor(6)).toBe("D1");
    expect(PD.sheetFor(7)).toBe("D2");
  });

  it("gives parts that are the same one bubble, marked typical with the count", () => {
    const c = PD.partCallouts(board());
    expect(c.map((x: any) => x.title)).toEqual(["Battery 9 V", "Resistor 1 kΩ", "LED"]);
    const res = c[1];
    expect(res.count).toBe(3);
    expect(res.typical).toBe(true);
    expect(c[0].typical).toBe(false);
    expect(c[2].mark).toBe("3");
    expect(c[2].sheet).toBe("D1");
  });

  it("puts a shared bubble on the copy furthest from the others", () => {
    const res = PD.partCallouts(board())[1];
    // The battery is chosen first at x=-4; R3 at x=6 is the furthest resistor.
    expect(res.partId).toBe("r3");
    expect(res.at[1]).toBeGreaterThan(0.6);
  });

  it("draws section A and B across the whole circuit", () => {
    const s = PD.sections(board());
    expect(s.map((x: any) => x.mark)).toEqual(["A", "B"]);
    expect(s[0].at[2]).toBeLessThan(-3.3);
    expect(s[0].end[2]).toBeGreaterThan(3.3);
    expect(s[1].at[0]).toBeLessThan(-4.8);
    expect(PD.sections([])).toEqual([]);
  });

  it("numbers the parts a section cuts through", () => {
    const parts = board();
    const [a] = PD.sections(parts);
    const open = PD.openCallout(a, parts, CC);
    expect(open.cut).toEqual(a.plane);
    expect(open.listTitle).toBe("Cut through");
    expect(open.keynotes.map((k: any) => k.text)).toEqual(["R2 Resistor"]);
    expect(open.keynotes[0].at[1]).toBeGreaterThan(0.6);
  });

  it("lists what a part is made of when its detail opens", () => {
    const parts = board();
    const res = PD.partCallouts(parts)[1];
    const open = PD.openCallout(res, parts, CC);
    expect(open.listTitle).toBe("Made of");
    expect(open.keynotes[0]).toEqual({ n: 1, text: "Alumina Ceramic Substrate", at: null });
    expect(open.keynotes.map((k: any) => k.text)).toContain("Carbon Film");
    expect(open.cut).toBeNull();
    // Framed on the part itself, a little round it.
    expect(open.frame.min[0]).toBeCloseTo(4.9, 5);
  });

  it("has no made-of keynotes for a part with no composition", () => {
    expect(PD.madeOf("flux-capacitor", CC)).toEqual([]);
    expect(PD.madeOf("resistor", null)).toEqual([]);
  });

  it("makes a detail at any spot from the parts round it", () => {
    const parts = board();
    const c = PD.spotCallout([0.4, 0.3, -3], 4, parts);
    expect(c.kind).toBe("spot");
    expect(c.mark).toBe("4");
    expect(c.title).toBe("At R1");
    const open = PD.openCallout(c, parts, CC);
    expect(open.listTitle).toBe("Parts here");
    expect(open.keynotes.map((k: any) => k.text).slice(0, 2).sort()).toEqual(["R1 Resistor", "R2 Resistor"]);
  });

  it("calls an empty spot a plain detail", () => {
    expect(PD.spotCallout([40, 0, 40], 1, board()).title).toBe("Detail");
  });
});
