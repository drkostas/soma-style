/**
 * Which classes `Text` renders with. Kept apart from the component so it can be tested without
 * React Native.
 */
export type TextVariant =
  | "display"
  | "headline"
  | "title"
  | "body"
  | "caption"
  | "eyebrow"
  | "micro";

const VARIANTS: Record<TextVariant, { type: string; color: string }> = {
  display: { type: "text-display", color: "text-text" },
  headline: { type: "text-headline", color: "text-text" },
  title: { type: "text-title", color: "text-text" },
  body: { type: "text-body", color: "text-text" },
  caption: { type: "text-caption", color: "text-text" },
  eyebrow: { type: "text-eyebrow uppercase", color: "text-text-muted" },
  micro: { type: "text-micro", color: "text-text-muted" },
};

/**
 * The first word of every colour `text-<colour>` can name: the preset's, then Tailwind's own.
 * `base` is left out on purpose. The preset has a colour and Tailwind a font size of that name, and
 * `text-base` is written for the size.
 */
export const TEXT_COLORS: ReadonlySet<string> = new Set([
  "ink", "surface", "border", "text", "warm", "teal", "indigo", "lime", "fiber", "success", "warning", "danger",
  "inherit", "current", "transparent", "black", "white",
  "slate", "gray", "zinc", "neutral", "stone", "red", "orange", "amber", "yellow", "green", "emerald", "cyan",
  "sky", "blue", "violet", "purple", "fuchsia", "pink", "rose",
]);

/** Whether one class sets the text colour in every state (`hover:text-danger` does not). */
function setsColor(cls: string): boolean {
  const m = /^!?text-(.+)$/.exec(cls);
  if (!m) return false;
  if (m[1].startsWith("[")) return /^\[(#|rgb|hsl|color:|var\(--color)/.test(m[1]);
  return TEXT_COLORS.has(m[1].split(/[-/]/)[0]);
}

/**
 * The variant's classes and the caller's. The variant's default colour is left out when the caller
 * names one: two colour classes weigh the same, so the stylesheet's order would decide between them,
 * and it puts `text-danger` before `text-text`.
 */
export function textClass(variant: TextVariant, className?: string): string {
  const { type, color } = VARIANTS[variant];
  const own = className?.split(/\s+/).filter(Boolean) ?? [];
  return [type, ...(own.some(setsColor) ? [] : [color]), ...own].join(" ");
}
