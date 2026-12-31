import fs from "node:fs";
import { createHash } from "node:crypto";
const dir = "mobile/www/";
for (const file of ["icon.svg", "icon-512.png", "THIRD_PARTY_NOTICES.txt"]) fs.copyFileSync("public/" + file, dir + file);
const index = fs
  .readFileSync(dir + "index.html", "utf8")
  .replace('href="/icon.svg"', 'href="./icon.svg"')
  .replace("initial-scale=1.0", "initial-scale=1.0, viewport-fit=cover")
  .replace(
    "</head>",
    [
      '<link rel="manifest" href="./manifest.webmanifest">',
      '<link rel="apple-touch-icon" href="./icon-512.png">',
      '<meta name="apple-mobile-web-app-capable" content="yes">',
      '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
      "</head>",
    ].join("\n"),
  );
fs.writeFileSync(dir + "index.html", index);
fs.writeFileSync(
  dir + "manifest.webmanifest",
  JSON.stringify({
    id: "./",
    start_url: "./",
    scope: "./",
    name: "Teach Me",
    short_name: "Teach Me",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [{ src: "./icon-512.png", sizes: "512x512", type: "image/png" }],
  }),
);
fs.cpSync("public/strokes", dir + "strokes", {recursive:true});
const files = fs
  .readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile())
  .map((x) => x.parentPath.replaceAll("\\", "/").replace(/^mobile\/www\/?/, "") + "/" + x.name)
  .map((x) => "./" + x.replace(/^\//, ""));
const hash = createHash("sha256");
for (const file of files) hash.update(fs.readFileSync(dir + file));
const code = fs.readFileSync("mobile/service-worker.js", "utf8");
const version = hash.update(code).digest("hex").slice(0, 16);
fs.writeFileSync(dir + "sw.js", 'const version="teach-me-' + version + '";const files=' + JSON.stringify(files) + ";\n" + code);
