// Colour choices for every style in the graphic maker (Kai, 2 Dec 2026:
// "all styles should only have the yellow, pink, cyan and navy variants, no
// others please"). One shared set of roles; each style maps its own parts
// onto them.

const NAVY = "#071130";
const PINK = "#ff47b9";
const PINK_INK = "#c8007f";
const CYAN = "#2fd9df";
const YELLOW = "#ffd90f";
const WHITE = "#ffffff";

export type Colours = "yellow" | "pink" | "cyan" | "navy";
export const COLOUR_KEYS: Colours[] = ["yellow", "pink", "cyan", "navy"];

export type Theme = {
  label: string;
  swatch: [string, string]; // for the chip
  bg: string; // background
  bg2: string; // a lighter/brighter tone of the background
  deep: string; // a much darker tone (gradients, shading)
  fg: string; // main words on the background
  soft: string; // quieter words on the background
  accent: string; // shapes and highlights on the background
  accentText: string; // coloured words on the background (readable)
  accent2: string; // a second highlight colour
  pop: string; // the brand colour that stands out on photos / dark
  light: string; // frames and outlines
  dark: boolean; // is the background dark?
};

export const THEMES: Record<Colours, Theme> = {
  yellow: {
    label: "Yellow",
    swatch: [YELLOW, PINK],
    bg: YELLOW,
    bg2: "#ffe75a",
    deep: "#b88700",
    fg: NAVY,
    soft: "rgba(7,17,48,0.72)",
    accent: PINK,
    accentText: PINK_INK,
    accent2: CYAN,
    pop: YELLOW,
    light: WHITE,
    dark: false,
  },
  pink: {
    label: "Pink",
    swatch: [PINK, YELLOW],
    bg: PINK,
    bg2: "#ff7ccd",
    deep: "#a3006a",
    fg: NAVY,
    soft: "rgba(7,17,48,0.72)",
    accent: YELLOW,
    accentText: WHITE,
    accent2: CYAN,
    pop: PINK,
    light: WHITE,
    dark: false,
  },
  cyan: {
    label: "Cyan",
    swatch: [CYAN, PINK],
    bg: CYAN,
    bg2: "#7beef1",
    deep: "#08787d",
    fg: NAVY,
    soft: "rgba(7,17,48,0.72)",
    accent: PINK,
    accentText: PINK_INK,
    accent2: YELLOW,
    pop: CYAN,
    light: WHITE,
    dark: false,
  },
  navy: {
    label: "Navy",
    swatch: [NAVY, PINK],
    bg: NAVY,
    bg2: "#16245a",
    deep: "#02040c",
    fg: WHITE,
    soft: "rgba(255,255,255,0.75)",
    accent: PINK,
    accentText: YELLOW,
    accent2: CYAN,
    pop: YELLOW,
    light: WHITE,
    dark: true,
  },
};

// "#rrggbb" + alpha → "rgba(…)".
export function alpha(hex: string, a: number) {
  if (!hex.startsWith("#")) return hex;
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// The older palette shape some styles still read (Ember, Gallery, Postcard,
// Rally), now made from the themes.
export type Palette = {
  label: string;
  swatch: [string, string];
  bg: string;
  ink: string; // Ember's words
  text: string; // Postcard's main words
  accent: string; // Postcard's coloured lines
  head: string; // Gallery's heading (on a photo)
  // Glows round the edges: [x, y, radius (share of width/height), colour]
  glows: [number, number, number, string][];
};

export const PALETTES: Record<Colours, Palette> = Object.fromEntries(
  COLOUR_KEYS.map((k) => {
    const t = THEMES[k];
    const g = t.dark ? t.accent : WHITE;
    const g2 = t.dark ? t.accent2 : t.accent;
    return [
      k,
      {
        label: t.label,
        swatch: t.swatch,
        bg: t.bg,
        ink: t.fg,
        text: t.fg,
        accent: t.accentText,
        head: t.pop === YELLOW && !t.dark ? YELLOW : t.pop,
        glows: [
          [0, 0.12, 0.5, alpha(g, t.dark ? 0.45 : 0.4)],
          [0, 0.55, 0.62, alpha(g2, t.dark ? 0.55 : 0.35)],
          [0.12, 1, 0.55, alpha(g, t.dark ? 0.4 : 0.35)],
          [1, 1, 0.42, alpha(g2, t.dark ? 0.45 : 0.3)],
          [1, 0.66, 0.32, alpha(g, t.dark ? 0.35 : 0.3)],
        ],
      } satisfies Palette,
    ];
  }),
) as Record<Colours, Palette>;
