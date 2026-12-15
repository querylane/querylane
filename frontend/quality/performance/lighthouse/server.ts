#!/usr/bin/env bun

import { existsSync, readdirSync, readFileSync } from "node:fs";
import type {
  IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from "node:http";
import { createServer } from "node:http";
import nodePath from "node:path";
import { env } from "node:process";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { observeTask } from "../../../src/lib/background-task";
import { isNonEmptyString } from "../../../src/lib/value-guards";
import { createLighthouseMockResponse, JSON_HEADERS } from "./responses";

const DEFAULT_PORT = 4173;
const MAX_PORT = 65_535;
const DECIMAL_PORT = /^\d+$/u;

const FRONTEND_ROOT = nodePath.join(import.meta.dirname, "../../..");

const DEFAULT_DIST_DIR = nodePath.join(FRONTEND_ROOT, "dist");

const HTTP_NOT_FOUND = 404;

const HTTP_INTERNAL_SERVER_ERROR = 500;

const ONE_YEAR_CACHE_SECONDS = 31_536_000;

const IMMUTABLE_STATIC_CACHE_CONTROL = `public, max-age=${ONE_YEAR_CACHE_SECONDS}, immutable`;

const NO_CACHE_CONTROL = "no-cache";

const LEADING_SLASH_PATTERN = /^[/\\]+/u;

const COMPRESSIBLE_CONTENT_TYPE_PREFIXES = [
  "application/json",
  "image/svg+xml",
  "text/",
];

interface StaticBodyCacheEntry {
  brotliBody?: Buffer | undefined;
  gzipBody?: Buffer | undefined;
  sourceBody: Buffer;
}

const staticBodyCache = new Map<string, StaticBodyCacheEntry>();

const contentTypeFor = (filePath: string) => {
  if (filePath.endsWith(".html")) {
    return "text/html; charset=utf-8";
  }

  if (filePath.endsWith(".js")) {
    return "text/javascript; charset=utf-8";
  }

  if (filePath.endsWith(".css")) {
    return "text/css; charset=utf-8";
  }

  if (filePath.endsWith(".json")) {
    return "application/json; charset=utf-8";
  }

  if (filePath.endsWith(".svg")) {
    return "image/svg+xml; charset=utf-8";
  }

  if (filePath.endsWith(".txt")) {
    return "text/plain; charset=utf-8";
  }

  if (filePath.endsWith(".woff2")) {
    return "font/woff2";
  }

  return "application/octet-stream";
};

const resolveDistFilePath = (distDir: string, pathname: string) => {
  const decodedPathname = decodeURIComponent(pathname);

  const normalizedPathname = nodePath
    .normalize(decodedPathname)
    .replace(LEADING_SLASH_PATTERN, "");

  const relativePath = normalizedPathname || "index.html";
  const resolvedDistDir = nodePath.resolve(distDir);
  const filePath = nodePath.resolve(resolvedDistDir, relativePath);

  const insideDistDir =
    filePath === resolvedDistDir ||
    filePath.startsWith(`${resolvedDistDir}${nodePath.sep}`);

  return insideDistDir ? filePath : null;
};

const shouldServeSpaFallback = (request: Request) => {
  if (!(request.method === "GET" || request.method === "HEAD")) {
    return false;
  }

  const acceptHeader = request.headers.get("accept") ?? "";
  const { pathname } = new URL(request.url);

  return acceptHeader.includes("text/html") || !pathname.includes(".");
};

const acceptsContentEncoding = (request: Request, encoding: "br" | "gzip") => {
  const acceptEncoding = request.headers.get("accept-encoding") ?? "";

  return acceptEncoding
    .split(",")
    .some((value) => value.trim().toLowerCase().split(";").at(0) === encoding);
};

const isCompressibleContentType = (contentType: string) => {
  const normalizedContentType = contentType.toLowerCase();

  return COMPRESSIBLE_CONTENT_TYPE_PREFIXES.some((prefix) =>
    normalizedContentType.startsWith(prefix)
  );
};

const createStaticBodyCacheEntry = (filePath: string) => {
  const sourceBody = readFileSync(filePath);

  if (!isCompressibleContentType(contentTypeFor(filePath))) {
    return { sourceBody };
  }

  return {
    brotliBody: brotliCompressSync(sourceBody),
    gzipBody: gzipSync(sourceBody),
    sourceBody,
  };
};

const getStaticBodyCacheEntry = (filePath: string) => {
  const cachedEntry = staticBodyCache.get(filePath);

  if (cachedEntry) {
    return cachedEntry;
  }

  const entry = createStaticBodyCacheEntry(filePath);

  staticBodyCache.set(filePath, entry);

  return entry;
};

const encodedStaticBody = ({
  filePath,
  request,
}: {
  filePath: string;
  request: Request;
}) => {
  const entry = getStaticBodyCacheEntry(filePath);

  if (acceptsContentEncoding(request, "br") && entry.brotliBody) {
    return {
      body: entry.brotliBody,
      contentEncoding: "br" as const,
    };
  }

  if (acceptsContentEncoding(request, "gzip") && entry.gzipBody) {
    return {
      body: entry.gzipBody,
      contentEncoding: "gzip" as const,
    };
  }

  return { body: entry.sourceBody, contentEncoding: null };
};

const responseBodyInit = (body: Buffer) => {
  const copy = new Uint8Array(body.byteLength);

  copy.set(body);

  return copy.buffer;
};

const cacheControlForPathname = (pathname: string) =>
  pathname.startsWith("/static/")
    ? IMMUTABLE_STATIC_CACHE_CONTROL
    : NO_CACHE_CONTROL;

const createStaticFileResponse = ({
  cachePathname,
  filePath,
  request,
}: {
  cachePathname: string;
  filePath: string;
  request: Request;
}) => {
  const contentType = contentTypeFor(filePath);

  const { body, contentEncoding } = encodedStaticBody({
    filePath,
    request,
  });

  const headers = new Headers({
    "Cache-Control": cacheControlForPathname(cachePathname),
    "Content-Length": String(body.byteLength),
    "Content-Type": contentType,
  });

  if (contentEncoding) {
    headers.set("Content-Encoding", contentEncoding);

    headers.set("Vary", "Accept-Encoding");
  }

  return new Response(
    request.method === "HEAD" ? null : responseBodyInit(body),
    { headers }
  );
};

const createStaticResponse = (request: Request, distDir = DEFAULT_DIST_DIR) => {
  const readable = request.method === "GET" || request.method === "HEAD";
  const { pathname } = new URL(request.url);

  const filePath = readable
    ? resolveDistFilePath(distDir, pathname)
    : undefined;

  if (isNonEmptyString(filePath) && existsSync(filePath)) {
    return createStaticFileResponse({
      cachePathname: pathname,
      filePath,
      request,
    });
  }

  const indexPath = nodePath.join(distDir, "index.html");

  return readable && shouldServeSpaFallback(request) && existsSync(indexPath)
    ? createStaticFileResponse({
        cachePathname: "/index.html",
        filePath: indexPath,
        request,
      })
    : undefined;
};

const handleLighthouseRequest = (
  request: Request,
  distDir = DEFAULT_DIST_DIR
) => {
  const mockResponse = createLighthouseMockResponse(request);

  if (mockResponse) {
    return mockResponse;
  }

  const staticResponse = createStaticResponse(request, distDir);

  if (staticResponse) {
    return staticResponse;
  }

  return Response.json(
    {
      code: "not_found",
      message: "No Lighthouse mock matched.",
    },
    { headers: JSON_HEADERS, status: HTTP_NOT_FOUND }
  );
};

const primeStaticResponseCache = (distDir = DEFAULT_DIST_DIR) => {
  if (!existsSync(distDir)) {
    return;
  }

  const entries = readdirSync(distDir, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = nodePath.join(distDir, entry.name);

    if (entry.isDirectory()) {
      if (entry.name === "lighthouse") {
        continue;
      }

      primeStaticResponseCache(entryPath);

      continue;
    }

    if (entry.isFile()) {
      getStaticBodyCacheEntry(entryPath);
    }
  }
};

const readPort = () => {
  const { PORT: runtimePort } = env;
  const rawPort = runtimePort?.trim();

  if (!(isNonEmptyString(rawPort) && DECIMAL_PORT.test(rawPort))) {
    return DEFAULT_PORT;
  }

  const port = Number(rawPort);

  return Number.isSafeInteger(port) && port >= 0 && port <= MAX_PORT
    ? port
    : DEFAULT_PORT;
};

const headersFromIncoming = (headers: IncomingHttpHeaders) => {
  const requestHeaders = new Headers();

  for (const [key, value] of Object.entries(headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        requestHeaders.append(key, item);
      }

      continue;
    }

    if (typeof value === "string") {
      requestHeaders.set(key, value);
    }
  }

  return requestHeaders;
};

const startLighthouseMockServer = () => {
  const port = readPort();
  const hostname = "127.0.0.1";

  primeStaticResponseCache();

  const server = createServer((incomingRequest, outgoingResponse) => {
    observeTask(
      sendLighthouseResponse(incomingRequest, outgoingResponse, {
        hostname,
        port,
      }),
      (requestError: unknown) => {
        outgoingResponse.writeHead(HTTP_INTERNAL_SERVER_ERROR, {
          "Content-Type": "text/plain",
        });

        outgoingResponse.end(
          requestError instanceof Error ? requestError.message : "Error"
        );
      }
    );
  });

  server.listen(port, hostname, () => {
    console.log(`Lighthouse mock server ready on http://${hostname}:${port}`);
  });

  return server;
};

const sendLighthouseResponse = async (
  incomingRequest: IncomingMessage,
  outgoingResponse: ServerResponse,
  { hostname, port }: { hostname: string; port: number }
) => {
  try {
    incomingRequest.resume();

    const host = incomingRequest.headers.host ?? `${hostname}:${port}`;

    const request = new Request(`http://${host}${incomingRequest.url ?? "/"}`, {
      headers: headersFromIncoming(incomingRequest.headers),
      method: incomingRequest.method ?? "GET",
    });

    const response = handleLighthouseRequest(request);

    const body = await response.arrayBuffer();

    outgoingResponse.writeHead(
      response.status,
      Object.fromEntries(response.headers.entries())
    );

    outgoingResponse.end(Buffer.from(body));
  } catch (error: unknown) {
    outgoingResponse.writeHead(HTTP_INTERNAL_SERVER_ERROR, {
      "Content-Type": "text/plain",
    });

    outgoingResponse.end(error instanceof Error ? error.message : "Error");
  }
};

if (import.meta.main) {
  startLighthouseMockServer();
}

export { handleLighthouseRequest, startLighthouseMockServer };
