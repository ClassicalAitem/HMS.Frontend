// Derives a readable, app-wide palette from a single user-picked color.
// Text is automatic or picked by the user, and always kept readable on the chosen
// background; lighter/darker shades are derived for cards and borders.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// "#abc" / "#aabbcc" -> {r,g,b} (0-255). Returns null for anything unparseable.
export const hexToRgb = (hex) => {
  if (typeof hex !== "string") return null;
  let value = hex.trim().replace(/^#/, "");
  if (value.length === 3) {
    value = value
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
};

const rgbToHex = ({ r, g, b }) =>
  "#" +
  [r, g, b]
    .map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0"))
    .join("");

const rgbToHsl = ({ r, g, b }) => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return { h, s: s * 100, l: l * 100 };
};

const hslToRgb = ({ h, s, l }) => {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return { r: (rp + m) * 255, g: (gp + m) * 255, b: (bp + m) * 255 };
};

const adjustLightness = (hex, deltaL) => {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const hsl = rgbToHsl(rgb);
  return rgbToHex(hslToRgb({ ...hsl, l: clamp(hsl.l + deltaL, 0, 100) }));
};

// WCAG relative luminance (0 = black, 1 = white).
export const relativeLuminance = (hex) => {
  const rgb = hexToRgb(hex);
  if (!rgb) return 1;
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
};

/** How strongly two colours stand apart, from 1 (the same) to 21 (black on white). */
export const contrast = (a, b) => {
  const [low, high] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

const READABLE = 4.5; // The usual minimum for normal text
const DARK_TEXT = "#111827";
const LIGHT_TEXT = "#f8fafc";
// The app's green, red and other meaning colours when used for text
const MEANING = { primary: "#00853a", error: "#c9303a", success: "#15803d", warning: "#f2b233", info: "#1671b8" };
const worstContrast = (text, surfaces) => Math.min(...surfaces.map((surface) => contrast(text, surface)));

/** The picked text colour, moved lighter or darker only as far as it takes to be readable. */
const readableText = (hex, surfaces, fallback) => {
  const start = rgbToHex(hexToRgb(hex));
  const step = relativeLuminance(fallback) > 0.5 ? 2 : -2;
  for (let moved = 0; moved <= 100; moved += 2) {
    const text = adjustLightness(start, (moved / 2) * step);
    if (worstContrast(text, surfaces) >= READABLE) return text;
  }
  return fallback;
};

const surfacesFor = (base200, isLight) => {
  // Cards sit slightly off the canvas; borders are a stronger step for definition.
  const lighter = adjustLightness(base200, isLight ? 7 : 9);
  // On a mid-dark page a lighter card would swallow light text, so the card goes darker instead
  const base100 = isLight || contrast("#ffffff", lighter) >= 7 ? lighter : adjustLightness(base200, -6);
  return { base100, base300: adjustLightness(base200, isLight ? -12 : 20) };
};

/**
 * Build a full, contrast-safe token set from a picked page color and, if given, a text color.
 * Returns null when the page color is not a valid hex color.
 */
export const deriveCustomTheme = (hex, textHex) => {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const base200 = rgbToHex(rgb); // the page canvas = exactly what the user picked

  // Dark or light text, whichever reads better on both the page and its cards
  const score = (text, light) => worstContrast(text, [base200, surfacesFor(base200, light).base100]);
  const isLight = score("#000000", true) >= score("#ffffff", false);
  const { base100, base300 } = surfacesFor(base200, isLight);
  const automatic = readableText(
    isLight ? DARK_TEXT : LIGHT_TEXT,
    [base100, base200],
    isLight ? "#000000" : "#ffffff"
  );

  const picked = hexToRgb(textHex);
  const baseContent = picked ? readableText(textHex, [base100, base200], automatic) : automatic;

  const meaning = Object.fromEntries(
    Object.entries(MEANING).map(([name, color]) => [name, readableText(color, [base100, base200], automatic)])
  );

  return {
    baseline: isLight ? "light" : "dark", // drives primary/accent/neutral defaults
    isLight,
    base100,
    base200,
    base300,
    baseContent,
    meaning,
    textAdjusted: Boolean(picked) && baseContent !== rgbToHex(picked),
  };
};

export default deriveCustomTheme;
