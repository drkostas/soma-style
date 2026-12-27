import { describe, expect, it } from "vitest";
import preset from "../../preset.js";
import { TEXT_COLORS, textClass } from "./text-class";

describe("textClass", () => {
  it("gives a text without classes its variant's size and colour", () => {
    expect(textClass("body")).toBe("text-body text-text");
    expect(textClass("micro")).toBe("text-micro text-text-muted");
    expect(textClass("eyebrow")).toBe("text-eyebrow uppercase text-text-muted");
  });

  it.each(["text-danger", "text-teal", "text-text-secondary", "text-text", "text-danger/70", "!text-danger", "text-white", "text-red-500", "text-[#fff]"])(
    "%s takes the place of the variant's colour",
    (color) => {
      expect(textClass("micro", `mt-1 ${color} font-bold`)).toBe(`text-micro mt-1 ${color} font-bold`);
    },
  );

  // Each of these starts like a colour class and is not one, so the text would lose its colour.
  it.each(["text-right", "text-[13px]", "text-lg", "text-title", "text-base", "hover:text-danger", "bg-danger", "border-teal"])(
    "%s keeps the variant's colour",
    (cls) => {
      expect(textClass("body", cls)).toBe(`text-body text-text ${cls}`);
    },
  );

  it("knows every colour of the preset", () => {
    const missing = Object.keys(preset.theme.extend.colors).filter((c) => c !== "base" && !TEXT_COLORS.has(c));
    expect(missing).toEqual([]);
  });
});

describe("the sizes of the preset", () => {
  // Roboto takes 1.172 times the size from its highest to its lowest point, and a "y" ends 0.031 above
  // the lowest. A lower line loses the same amount at both ends, so 1.172 - 2 * 0.031 is the least.
  // An eyebrow is always in capitals, and no capital goes below the line that far.
  it.each(Object.entries(preset.theme.extend.fontSize).filter(([name]) => name !== "eyebrow"))("%s leaves room for the lower end of a letter", (_name, size) => {
    const [letters, { lineHeight }] = size as [string, { lineHeight: string }];
    expect(parseFloat(lineHeight) / parseFloat(letters)).toBeGreaterThanOrEqual(1.11);
  });
});
