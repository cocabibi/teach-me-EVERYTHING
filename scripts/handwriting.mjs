import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Keep the original character records together in small, offline lookup files.
const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, "node_modules/hanzi-writer-data");
const out = path.join(root, "public/strokes");
fs.mkdirSync(out, { recursive: true });
const groups = Array.from({ length: 64 }, () => []);
for (const name of fs.readdirSync(source).sort()) {
  if (!/^\p{Script=Han}\.json$/u.test(name)) continue;
  const char = name.slice(0, -5);
  groups[char.codePointAt(0) % groups.length].push(JSON.stringify(char) + ":" + fs.readFileSync(path.join(source, name), "utf8"));
}
groups.forEach((group, i) =>
  fs.writeFileSync(
    path.join(out, i + ".json"),
    '{"_notice":"Teach Me, 2026. Original hanzi-writer-data 2.0.1 records grouped for offline lookup. Arphic Public License, see ARPHICPL.TXT.",' +
      group.join(",") +
      "}",
  ),
);
fs.copyFileSync(path.join(source, "ARPHICPL.TXT"), path.join(out, "ARPHICPL.TXT"));
console.log("Offline handwriting references:", groups.flat().length);
