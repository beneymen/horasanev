// Writes src/ipad-icons.js: drawings of the icons named in the sources the iPad page uses.
// Old Safari gets no <ha-icon>, and the full icon set would be megabytes.
import { readFileSync, writeFileSync } from "node:fs";
import * as mdi from "@mdi/js";

// Icons that people often pick for a room.
const names = new Set(["bed", "bed-double", "bed-single", "stairs", "stairs-up", "stairs-down", "home-floor-0", "home-floor-1", "home-floor-2", "home-floor-3", "television", "toilet", "tree", "dots-horizontal", "lamp", "floor-lamp", "ceiling-light", "led-strip-variant", "projector", "air-purifier"].map((n) => `mdi:${n}`));
for (const file of ["icons", "model", "ipad", "ipad-views"]) {
  for (const [name] of readFileSync(new URL(`../src/${file}.js`, import.meta.url), "utf8").matchAll(/mdi:[a-z0-9-]*[a-z0-9]/g)) names.add(name);
}
const lines = [...names].sort().flatMap((name) => {
  const path = mdi[name.replace(/[:-](\w)/g, (_, c) => c.toUpperCase())];
  if (!path) console.warn(`no drawing for ${name}`);
  return path ? [`  "${name}": "${path}",`] : [];
});
writeFileSync(new URL("../src/ipad-icons.js", import.meta.url), `// Made by scripts/make-ipad-icons.mjs from Material Design Icons (Apache-2.0). Do not edit.\nexport const ICONS = {\n${lines.join("\n")}\n};\n`);
