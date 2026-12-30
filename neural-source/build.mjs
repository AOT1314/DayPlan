import { build } from "esbuild";
import { zipSync } from "fflate";
import { createHash } from "node:crypto";
import {
  readFile,
  writeFile,
  readdir,
  mkdir,
  copyFile,
  access,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
const cwd = dirname(fileURLToPath(import.meta.url));
process.chdir(cwd);
const require = createRequire(import.meta.url);
const pdf = dirname(require.resolve("pdfjs-dist/package.json"));
const source = await access("static/planner.html")
  .then(() => "static/")
  .catch(() => "../");
const dest = process.argv[2] || "publish";
await mkdir(dest + "/neural", { recursive: true });
const assets = [];
const write = async (name, data, precache = false) => {
  await writeFile(dest + "/" + name, data);
  if (precache) assets.push(name);
};
const result = await build({
  entryPoints: { app: "src/entry.tsx" },
  outdir: dest + "/neural",
  format: "esm",
  splitting: true,
  jsx: "automatic",
  bundle: true,
  minify: true,
  platform: "browser",
  target: "safari16.4",
  define: { "process.env.NODE_ENV": '"production"' },
  chunkNames: "dep-[hash]",
  metafile: true,
  write: false,
  legalComments: "eof",
});
for (const f of result.outputFiles) {
  const name = "neural/" + f.path.split(/[\\/]/).pop();
  const meta = Object.entries(result.metafile.outputs).find(([k]) =>
    k.endsWith(name),
  )?.[1];
  await write(
    name,
    f.contents,
    !meta?.entryPoint?.includes("pdfjs-dist/") &&
      !meta?.entryPoint?.endsWith("extract.ts"),
  );
}
await write("planner.html", await readFile(source + "planner.html"), true);
await write(
  "manifest.webmanifest",
  await readFile(source + "manifest.webmanifest"),
  true,
);
const logo = await readFile("mark.svg");
const icon = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><linearGradient id="b" x1=".2" y1="0" x2=".72" y2="1"><stop stop-color="#36baff"/><stop offset=".52" stop-color="#1572ff"/><stop offset="1" stop-color="#473aec"/></linearGradient></defs><path d="M0 0H512V512H0Z" fill="url(#b)"/><g transform="translate(40 40) scale(10.8)">${logo
    .toString()
    .match(/<g .*<\/g>/s)[0]
    .replace("#4263ff", "#fff")
    .replace('stroke-width="2.8"', 'stroke-width="2.3"')}</g></svg>`,
);
for (const n of [180, 192, 512])
  await write(
    "neural/" + n + ".png",
    await sharp(icon).resize(n).png().toBuffer(),
    true,
  );
const splash = await sharp(icon)
  .resize(234)
  .composite([
    {
      input: Buffer.from(
        '<svg width="234" height="234"><rect width="100%" height="100%" rx="52" fill="white"/></svg>',
      ),
      blend: "dest-in",
    },
  ])
  .png()
  .toBuffer();
for (const scheme of ["light", "dark"])
  await write(
    "neural/launch-" + scheme + ".png",
    await sharp({
      create: {
        width: 1320,
        height: 2868,
        channels: 3,
        background: scheme === "dark" ? "#121214" : "#fff",
      },
    })
      .composite([{ input: splash, gravity: "centre" }])
      .png()
      .toBuffer(),
  );
const index = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'self';script-src 'self';connect-src 'self' https://api.deepseek.com http://127.0.0.1:11434;style-src 'self' 'unsafe-inline';img-src 'self' blob: data:;worker-src 'self' blob:;font-src 'self' data:;form-action 'self';base-uri 'self';object-src 'none'">
<meta name="referrer" content="no-referrer">
<title>Neural · 日程与知识空间</title>
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#121214">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Neural">
<link rel="manifest" href="./manifest.webmanifest">
<link rel="icon" href="./neural/192.png">
<link rel="apple-touch-icon" href="./neural/180.png">
${["light", "dark"].map((mode) => '<link rel="apple-touch-startup-image" href="./neural/launch-' + mode + '.png" media="(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: ' + mode + ')">').join("\n")}
<link rel="stylesheet" href="./neural/app.css">
</head>
<body><div id="root"><div class="loader boot"><img src="./neural/180.png" alt="Neural" width="78" height="78"><noscript>请启用 JavaScript，或打开<a href="./planner.html">DayPlan</a>。</noscript></div></div>
<script type="module" src="./neural/app.js"></script></body></html>`;
await write("index.html", index, true);
await write(
  "neural/pdf.worker.js",
  await readFile(join(pdf, "legacy/build/pdf.worker.min.mjs")),
);
const files = {};
for (const [directory, kind] of [
  ["cmaps", "cMapUrl"],
  ["standard_fonts", "standardFontDataUrl"],
]) {
  for (const f of await readdir(join(pdf, directory)))
    files[kind + "/" + f] = new Uint8Array(
      await readFile(join(pdf, directory, f)),
    );
}
await write("neural/pdf-resources.bin", zipSync(files, { level: 6 }));
let licences = "";
for (const p of [
  "react",
  "react-dom",
  "lucide-react",
  "fflate",
  "pdfjs-dist",
  "scheduler",
]) {
  const dir = dirname(require.resolve(p + "/package.json"));
  const filename = (await readdir(dir)).find((n) =>
    /^LICEN[CS]E(\..*)?$/i.test(n),
  );
  if (filename)
    licences +=
      p + "\n" + (await readFile(join(dir, filename), "utf8")) + "\n\n";
}
await write("neural/NOTICE.txt", licences);
const worker = await readFile("worker.js", "utf8");
const hash = createHash("sha256").update(worker);
for (const name of assets)
  hash.update(name).update(await readFile(dest + "/" + name));
const version = hash.digest("hex").slice(0, 16);
await write(
  "sw.js",
  worker
    .replace("__ID__", version)
    .replace("__ASSETS__", JSON.stringify(assets)),
);
console.log("ready", version, assets.length, "offline files");
