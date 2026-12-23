import { describe, expect, it } from "vitest";
import { formatSI } from "../src/components/arena/formatSI";

describe("readings keep three significant figures", () => {
  it("does not round small currents away", () => {
    expect(formatSI(35.4 / 10000, "A")).toBe("3.54mA");
    expect(formatSI(25e-6, "A")).toBe("25.0µA");
    expect(formatSI(2.5e-9, "A")).toBe("2.50nA");
  });
  it("shows fractions of an ohm", () => {
    expect(formatSI(0.22, "Ω")).toBe("220mΩ");
    expect(formatSI(0.05, "Ω", { space: true })).toBe("50.0 mΩ");
    expect(formatSI(10000, "Ω")).toBe("10.0kΩ");
    expect(formatSI(5e9, "Ω")).toBe("5.00GΩ");
  });
  it("carries 999.7 into the next prefix", () => {
    expect(formatSI(0.9997, "W")).toBe("1.00W");
    expect(formatSI(999.7, "W")).toBe("1.00kW");
  });
  it("keeps volts out of kV when asked", () => {
    expect(formatSI(1500, "V", { maxScale: 1 })).toBe("1500V");
    expect(formatSI(35.4, "V", { space: true, maxScale: 1 })).toBe("35.4 V");
  });
  it("says zero and no-reading plainly", () => {
    expect(formatSI(0, "A")).toBe("0A");
    expect(formatSI(Number.POSITIVE_INFINITY, "Ω")).toBe("—Ω");
  });
});
