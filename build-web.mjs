import { build, transform } from "esbuild";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const hash8 = (content) => createHash("sha256").update(content).digest("hex").slice(0, 8);
const read = (p) => readFileSync(p, "utf8");
function copyDir(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const ent of readdirSync(src, { withFileTypes: true })) {
    const s = join(src, ent.name);
    const d = join(dest, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else copyFileSync(s, d);
  }
}

// Clean and recreate dist directories
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/js", { recursive: true });
mkdirSync("dist/css", { recursive: true });

// Bundle and minify JS (keeps dist/js/ 1 level below dist/ so ../data and ../assets resolve cleanly)
const jsResult = await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  minify: true,
  format: "esm",
  charset: "utf8",
  write: false,
});
const jsCode = jsResult.outputFiles[0].text;
const jsHash = hash8(jsCode);
const jsFile = `app.${jsHash}.js`;
writeFileSync(`dist/js/${jsFile}`, jsCode, "utf8");

// Concatenate and minify CSS in exact load order (keeps dist/css/ 1 level below dist/ so ../assets resolves cleanly)
const cssFiles = ["styles/game.css", "styles/combat.css", "styles/rift.css", "styles/v3.css"];
const rawCss = cssFiles.map(read).join("\n");
const cssResult = await transform(rawCss, { loader: "css", minify: true });
const cssHash = hash8(cssResult.code);
const cssFile = `style.${cssHash}.css`;
writeFileSync(`dist/css/${cssFile}`, cssResult.code, "utf8");

// Copy static data and assets (recursive copyFileSync avoids Node 24 cpSync bug on non-ASCII Windows paths)
copyDir("data", "dist/data");
copyDir("assets", "dist/assets");

// Rewrite index.html to point to single hashed CSS and JS bundles
let firstLinkReplaced = false;
let html = read("index.html").replace(
  /<link rel="stylesheet" href="\.\/styles\/[^"]+"\s*\/>/g,
  () => {
    if (firstLinkReplaced) return "";
    firstLinkReplaced = true;
    return `<link rel="stylesheet" href="./css/${cssFile}" />`;
  },
);
if (!firstLinkReplaced) throw new Error("No stylesheet links found in index.html");

const scriptPattern = /<script type="module" src="\.\/src\/main\.js"><\/script>/;
if (!scriptPattern.test(html)) throw new Error("Module script tag not found in index.html");
html = html.replace(scriptPattern, () => `<script type="module" src="./js/${jsFile}"></script>`);

writeFileSync("dist/index.html", html, "utf8");
writeFileSync("dist/.nojekyll", "", "utf8");

const kb = (s) => (Buffer.byteLength(s, "utf8") / 1024).toFixed(1) + " KB";
console.log("Web build ready in dist/:");
console.log(`  dist/index.html      ${kb(html)}`);
console.log(`  dist/css/${cssFile}  ${kb(cssResult.code)}`);
console.log(`  dist/js/${jsFile}    ${kb(jsCode)}`);
console.log("  dist/data/ & dist/assets/ copied, dist/.nojekyll created");
