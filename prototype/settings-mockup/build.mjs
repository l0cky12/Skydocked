import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

// One HTML file with everything inside, so that it opens from disk without a network.
const here = new URL("./", import.meta.url), chat = new URL("../chat-mockup/", here), read = (at, name) => readFileSync(new URL(name, at), "utf8");
// The provider logos of the real app, by the name of their file.
const at = new URL("../../app/src/assets/providers/", here), logos = { name: "logos", setup(b) { b.onResolve({ filter: /^virtual:logos$/ }, (a) => ({ path: a.path, namespace: "logos" })); b.onLoad({ filter: /.*/, namespace: "logos" }, () => ({ loader: "json", contents: JSON.stringify(Object.fromEntries(readdirSync(at).filter((f) => f.endsWith(".svg")).map((f) => [f.slice(0, -4), read(at, f)]))) })); } };
export async function page(entry, out, title, css = "") {
  const { outputFiles: [js] } = await build({ entryPoints: [new URL(entry, here).pathname], bundle: true, charset: "utf8", format: "iife", write: false, minify: true, plugins: [logos], loader: { ".svg": "text" } });
  const font = readFileSync(new URL("inter.woff2", chat)).toString("base64");
  const body = read(chat, "body.html").replace('<aside id="panel" hidden></aside>', '<aside id="panel" hidden></aside>\n    <div id="settings" hidden></div>').replace('<main id="main">', '<main id="main">\n      <div id="home-note" role="status" hidden></div>').replace(/<div id="controls".*?<\/div>/s, "<header>$&</header>").replace('<div id="pop"', '<div id="pop" role="region" aria-label="Menu"');
  writeFileSync(new URL(out, here), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>@font-face{font-family:"Skydocked Sans";src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 900}
${read(chat, "style.css")}${read(here, "style.css")}${css}</style></head><body>
${body}<script>${js.text.replaceAll("</script", "<\\/script")}</script></body></html>
`);
}
if (!process.argv[2]) await page("main.js", "skydocked-settings.html", "Skydocked Settings mock-up");
if (process.argv[2] === "variants") await page("variants/main.js", "variants/variants.html", "Three versions of Permissions, Vault and Boxes", read(here, "variants/variants.css"));
if (process.argv[2] === "rough") await page("rough/main.js", "rough/rough-versions.html", "Three rough versions of Settings", read(here, "rough/rough.css"));
