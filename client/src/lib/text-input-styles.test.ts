// Tailwind's named sizes (`text-sm`, `text-base`, ...) also set a line height.
// On iOS a TextInput with a line height draws typed text lower than its
// placeholder, so inputs must use a bare size such as `text-[16px]`.
const SIZE_WITH_LINE_HEIGHT = /(^|\s)(text-(xs|sm|base|lg|xl|\dxl)|leading-\S+)(\s|$)/;

// The app ships no Node typings, so declare the little that is used here.
const { readdirSync, readFileSync } = jest.requireActual<{
  readdirSync: (path: string, options: { recursive: true; encoding: "utf8" }) => string[];
  readFileSync: (path: string, encoding: "utf8") => string;
}>("node:fs");

// Relative to the package folder, where Jest runs.
const root = "src";

// The class string of every TextInput, whether inline or held in a constant.
const inputs = readdirSync(root, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
  .flatMap((file) => {
    const source = readFileSync(`${root}/${file}`, "utf8");
    return [...source.matchAll(/<TextInput\b[\s\S]*?\/>/g)].map(([element], index) => {
      const [, literal, constant] =
        element.match(/className=(?:"([^"]*)"|\{(\w+)\})/) ?? [];
      const classes =
        literal ??
        source.match(new RegExp(`const ${constant} =\\s*"([^"]*)"`))?.[1];
      return { name: `${file} #${index + 1}`, classes };
    });
  });

describe("TextInput styles", () => {
  it("finds the app's inputs", () => {
    expect(inputs.length).toBeGreaterThanOrEqual(7);
  });

  it.each(inputs)("$name sets no line height", ({ classes }) => {
    expect(classes).toBeDefined();
    expect(classes).not.toMatch(SIZE_WITH_LINE_HEIGHT);
  });
});
