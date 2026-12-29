const fs = require("node:fs");
const dir = "../frontend/dist";
fs.mkdirSync(dir, { recursive: true });
const font = "./node_modules/@fontsource-variable/inter";
fs.copyFileSync(font+"/LICENSE",dir+"/Inter-LICENSE.txt");
require("esbuild").buildSync({
  entryPoints: ["../frontend/main.jsx"],
  bundle: true,
  minify: true,
  loader: {".woff2":"file"},
  nodePaths: [__dirname + "/node_modules"],
  outfile: dir + "/app.js",
});
fs.writeFileSync(
  dir + "/index.html",
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Flow BotOps</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script></html>',
);

// Keep the existing root sign-in page and serve informational pages as static entries.
const index = fs.readFileSync(dir + "/index.html", "utf8");
fs.mkdirSync(dir + "/help", { recursive: true });
fs.writeFileSync(dir + "/help/index.html",
  index.replace("<title>Flow BotOps</title>", "<title>Help | Flow BotOps</title>"));

// Keep old bookmarks working without shipping a second content page.
fs.mkdirSync(dir + "/product", { recursive: true });
fs.writeFileSync(dir + "/product/index.html",
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/help/"><title>Help</title><a href="/help/">Help</a></html>');
