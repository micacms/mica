/** Answers with files, also in parts: a browser plays a video only so. */

import { createReadStream } from "node:fs";
import type { Stats } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname } from "node:path";
import { pipeline } from "node:stream";

const TYPES: Record<string, string> = {
  html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg",
  png: "image/png", webp: "image/webp", avif: "image/avif", gif: "image/gif", ico: "image/x-icon", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf",
  txt: "text/plain", xml: "application/xml", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", pdf: "application/pdf",
  wasm: "application/wasm", webmanifest: "application/manifest+json", gpx: "application/gpx+xml", geojson: "application/geo+json",
};

export const typeOf = (path: string): string => {
  const type = TYPES[extname(path).slice(1).toLowerCase()] ?? "application/octet-stream";
  return /^text|json|xml/.test(type) ? `${type}; charset=utf-8` : type;
};

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff" };

export function send(response: ServerResponse, code: number, type: string, body: string | Uint8Array, headers: Record<string, string> = {}): void {
  response.writeHead(code, { "content-type": type, "content-length": Buffer.byteLength(body), ...HEADERS, ...headers });
  response.end(response.req.method === "HEAD" ? undefined : body);
}

export function sendFile(request: IncomingMessage, response: ServerResponse, file: string, { size }: Stats): void {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "") ?? [];
  let start = 0, end = size - 1, code = 200;
  if (from || to) {
    start = from ? Number(from) : Math.max(0, size - Number(to));
    end = from && to ? Math.min(Number(to), size - 1) : size - 1;
    if (start > end) return send(response, 416, "text/plain; charset=utf-8", "", { "content-range": `bytes */${size}` });
    code = 206;
  }
  response.writeHead(code, {
    "content-type": typeOf(file),
    "content-length": size === 0 ? 0 : end - start + 1,
    "accept-ranges": "bytes",
    ...(code === 206 ? { "content-range": `bytes ${start}-${end}/${size}` } : {}),
    ...HEADERS,
  });
  if (request.method === "HEAD" || size === 0) return void response.end();
  pipeline(createReadStream(file, { start, end }), response, () => {});
}
