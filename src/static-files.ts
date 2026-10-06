import { readFile } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { join } from "node:path";

const assets = new Map<string, readonly [string, string]>([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/professional.css", ["professional.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/conversation.js", ["conversation.js", "text/javascript; charset=utf-8"]],
] as const);

export async function handleStaticFile(pathname: string, response: ServerResponse): Promise<boolean> {
  const asset = assets.get(pathname);
  if (!asset) return false;
  try {
    const contents = await readFile(join(process.cwd(), "public", asset[0]));
    response.writeHead(200, { "content-type": asset[1], "cache-control": "no-cache", "x-content-type-options": "nosniff" });
    response.end(contents);
  } catch {
    response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "Application asset could not be loaded." }));
  }
  return true;
}
