export interface ColorPalette {
  id: string;
  name: string;
  colors: string[];
  textColors?: string[];
}

export const COLOR_PALETTES: ColorPalette[] = [
  {
    id: "minimal-pastel",
    name: "Minimal Pastel",
    colors: [
      "#F4F4F5",
      "#E0E7FF",
      "#FCE7F3",
      "#FEF3C7",
      "#DCFCE7",
      "#E0F2FE",
      "#F3E8FF",
      "#FFE4E6",
    ],
    textColors: [
      "#18181B",
      "#1E1B4B",
      "#500724",
      "#451A03",
      "#052E16",
      "#082F49",
      "#3B0764",
      "#4C0519",
    ],
  },
  {
    id: "classic-vibrant",
    name: "Klassik",
    colors: [
      "#4F46E5",
      "#0EA5E9",
      "#10B981",
      "#F59E0B",
      "#F43F5E",
      "#8B5CF6",
      "#14B8A6",
      "#EC4899",
    ],
  },
  {
    id: "monochrome",
    name: "Oq-Qora",
    colors: [
      "#18181B",
      "#F4F4F5",
      "#3F3F46",
      "#E4E4E7",
      "#27272A",
      "#FAFAFA",
      "#52525B",
      "#D4D4D8",
    ],
    textColors: [
      "#FFFFFF",
      "#18181B",
      "#FFFFFF",
      "#18181B",
      "#FFFFFF",
      "#18181B",
      "#FFFFFF",
      "#18181B",
    ],
  },
  {
    id: "emerald-ocean",
    name: "Okean",
    colors: [
      "#0F766E",
      "#0284C7",
      "#059669",
      "#2563EB",
      "#0D9488",
      "#38BDF8",
      "#10B981",
      "#6366F1",
    ],
  },
];

export const DEFAULT_NAMES = [
  "Azizbek",
  "Malika",
  "Javohir",
  "Diyora",
  "Sardor",
  "Zilola",
  "Bekzod",
  "Madina",
];

export type FunModeType = "none" | "hearts" | "points" | "elimination";

export interface WheelEntry {
  id: string;
  rawLine: string;
  lineIndex: number;
  label: string;
  lives?: number;
  maxLives?: number;
  points?: number;
  targetPoints?: number;
}

/**
 * Parses raw textarea text (line by line) into structured wheel entries.
 */
export function parseLinesToEntries(
  rawText: string,
  activeFunMode: FunModeType = "none",
  livesMap: Record<string, number> = {},
  maxLives: number = 3,
  pointsMap: Record<string, number> = {},
  targetPoints: number = 3
): WheelEntry[] {
  const lines = rawText.split("\n");
  const entries: WheelEntry[] = [];

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const key = trimmed.toLowerCase();
    const currentLives =
      typeof livesMap[key] === "number" ? livesMap[key] : maxLives;
    const currentPoints =
      typeof pointsMap[key] === "number" ? pointsMap[key] : 0;

    entries.push({
      id: `line-${index}`,
      rawLine: line,
      lineIndex: index,
      label: trimmed,
      lives: activeFunMode === "hearts" ? currentLives : undefined,
      maxLives: activeFunMode === "hearts" ? maxLives : undefined,
      points: activeFunMode === "points" ? currentPoints : undefined,
      targetPoints: activeFunMode === "points" ? targetPoints : undefined,
    });
  });

  return entries;
}
