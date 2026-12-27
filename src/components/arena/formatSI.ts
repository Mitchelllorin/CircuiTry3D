/**
 * A reading in engineering form: three significant figures, scaled through
 * the SI prefixes (n, µ, m, none, k, M, G) so the figure always sits between 1
 * and 999.
 *
 * The plates and the dashboard used to round to whole milli-units or to fixed
 * decimals. 35.4 V across 10.0 kΩ read "4mA" (it is 3.54 mA), a capacitor's
 * 25 µA leakage read "0mA", and a 0.22 Ω coil read "0Ω". A real meter keeps
 * its significant figures; so does this.
 *
 * Mitchell, 22 Dec 2026: "fix the rounding".
 */
const PREFIXES: readonly { scale: number; symbol: string }[] = [
  { scale: 1e9, symbol: "G" },
  { scale: 1e6, symbol: "M" },
  { scale: 1e3, symbol: "k" },
  { scale: 1, symbol: "" },
  { scale: 1e-3, symbol: "m" },
  { scale: 1e-6, symbol: "µ" },
  { scale: 1e-9, symbol: "n" },
];

export type FormatSIOptions = {
  /** Significant figures, default 3. */
  digits?: number;
  /** A space between the number and the unit ("3.54 mA"), default false. */
  space?: boolean;
  /** The largest prefix allowed, e.g. 1 to keep volts out of kV. Default 1e9. */
  maxScale?: number;
};

export function formatSI(value: number, unit: string, options: FormatSIOptions = {}): string {
  const { digits = 3, space = false, maxScale = 1e9 } = options;
  const gap = space ? " " : "";
  if (!Number.isFinite(value)) return `—${gap}${unit}`;
  if (value === 0) return `0${gap}${unit}`;
  const sign = value < 0 ? "-" : "";
  const magnitude = Math.abs(value);
  const allowed = PREFIXES.filter((prefix) => prefix.scale <= maxScale);
  let index = allowed.findIndex((prefix) => magnitude >= prefix.scale);
  if (index < 0) index = allowed.length - 1;
  let scaled = magnitude / allowed[index].scale;
  let text = scaled.toPrecision(digits);
  // 999.7 rounds up to "1.00e+3": carry it into the next prefix up.
  if (Number(text) >= 1000 && index > 0) {
    index -= 1;
    scaled = magnitude / allowed[index].scale;
    text = scaled.toPrecision(digits);
  }
  if (/e/.test(text)) text = String(Number(text));
  return `${sign}${text}${gap}${allowed[index].symbol}${unit}`;
}
