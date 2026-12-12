// No Next server, auth bypass, environment file, database, or external API.
// Only the real React UI and compiled application CSS use production source.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
function fromStore(prefix, name) {
  const entry = readdirSync(path.join(root, "node_modules/.pnpm")).find((n) =>
    n.startsWith(prefix)
  );
  if (!entry) throw new Error(`Missing installed test dependency: ${name}`);
  return createRequire(
    path.join(root, "node_modules/.pnpm", entry, "node_modules", name, "package.json")
  )(name);
}
const { build } = fromStore("esbuild@", "esbuild");
const postcss = fromStore("postcss@", "postcss");
const tailwind = require("@tailwindcss/postcss");
const css =
  (
    await postcss([tailwind()]).process(readFileSync("app/globals.css", "utf8"), {
      from: path.join(root, "app/globals.css"),
    })
  ).css + readFileSync("app/palette.css", "utf8");
const stubs = {
  "next/navigation": `export function usePathname(){return new URLSearchParams(location.search).get('route')||'/client/plan'};const router={refresh(){window.dispatchEvent(new Event('fixture-refresh'))},push(url){location.href=url},replace(url){location.replace(url)},back(){history.back()}};export function useRouter(){return router}`,
  "next/link": `import React from 'react';export const useLinkStatus=()=>({pending:false});export default function Link({children,prefetch,replace,scroll,...props}){return <a {...props}>{children}</a>}`,
  "next/image": `import React from 'react';export default function Image({fill,priority,unoptimized,...props}){return <img {...props}/>}`,
  "@clerk/nextjs": `import React from 'react';export const SignedIn=({children})=>children;export const UserButton=()=> <button aria-label="Synthetic account" style={{minWidth:48,minHeight:48}}>JD</button>;export const useUser=()=>({user:{id:'synthetic-user'},isSignedIn:true});export const useAuth=()=>({userId:'synthetic-user',isSignedIn:true});`,
  "@/app/actions/messages": `export async function sendMessage(input){const r=await fetch('/__test/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});if(!r.ok)throw new Error('Synthetic connection failure');return r.json()}`,
  "@/app/actions/intake": `export async function saveClientIntakeDraft(input){const r=await fetch('/__test/intake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});if(!r.ok)throw new Error('Synthetic save failure');return r.json()}`,
};
const bundle = await build({
  entryPoints: ["tests/mobile/fixture-app.jsx"],
  bundle: true,
  write: false,
  outfile: "mobile-fixture.js",
  platform: "browser",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"test"' },
  plugins: [
    {
      name: "synthetic-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /^(next\/(navigation|link|image)|@clerk\/nextjs|@\/app\/actions\/(messages|intake))$/,
          },
          (args) => ({ path: args.path, namespace: "synthetic" })
        );
        b.onLoad({ filter: /.*/, namespace: "synthetic" }, (args) => ({
          contents: stubs[args.path],
          loader: "jsx",
          resolveDir: root,
        }));
      },
    },
  ],
});
const js = bundle.outputFiles.find((f) => f.path.endsWith(".js")).text;
const moduleCss = bundle.outputFiles
  .filter((f) => f.path.endsWith(".css"))
  .map((f) => f.text)
  .join("\n");
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:4192");
  res.setHeader("Cache-Control", "no-store");
  if (url.pathname === "/health") return res.end("synthetic-mobile-fixtures");
  if (url.pathname === "/fixture.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(js);
  }
  if (url.pathname.startsWith("/brand/") && !url.pathname.includes("..")) {
    try {
      res.setHeader("Content-Type", "image/png");
      return res.end(readFileSync(path.join(root, "public", url.pathname)));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/__test/")) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: "Synthetic transport must be configured by the test" }));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="en" class="dark"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${css}\n${moduleCss}\nbody{--font-sora:system-ui;--font-chakra:system-ui;--font-geist-mono:monospace}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`
  );
});
server.listen(4192, "127.0.0.1");
