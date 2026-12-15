import { once } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:http";
import { buffer } from "node:stream/consumers";
import { observeTask } from "../../src/lib/background-task";

const LOOPBACK = "127.0.0.1";
const HTTP_INTERNAL_SERVER_ERROR = 500;

type HttpHandler = (request: Request) => Response | Promise<Response>;

const requestHeaders = (message: IncomingMessage) => {
  const headers = new Headers();

  for (const [name, value] of Object.entries(message.headers)) {
    if (Array.isArray(value)) {
      for (const entry of value) {
        headers.append(name, entry);
      }
    } else if (value !== undefined) {
      headers.set(name, value);
    }
  }

  return headers;
};

const respond = async (
  input: IncomingMessage,
  output: ServerResponse,
  { origin, handle }: { origin: string; handle: HttpHandler }
) => {
  const method = input.method ?? "GET";

  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : Uint8Array.from(await buffer(input));

  const controller = new AbortController();

  output.once("close", () => {
    if (!output.writableFinished) {
      controller.abort();
    }
  });

  const request = new Request(new URL(input.url ?? "/", origin), {
    ...(body === undefined || body.length === 0 ? {} : { body }),
    headers: requestHeaders(input),
    method,
    signal: controller.signal,
  });

  const response = await handle(request);

  if (controller.signal.aborted) {
    return;
  }

  const bytes = new Uint8Array(await response.arrayBuffer());

  output.writeHead(response.status, Object.fromEntries(response.headers));

  output.end(bytes);
};

const serveLoopback = async (handle: HttpHandler) => {
  const failures: { error: unknown; request: string }[] = [];

  const server = createServer({ keepAliveTimeout: 0 }, (input, output) => {
    observeTask(
      respond(input, output, { origin, handle }),
      (requestError: unknown) => {
        failures.push({
          error: requestError,
          request: `${input.method ?? "GET"} ${input.url?.split("?")[0] ?? "/"}`,
        });

        output.writeHead(HTTP_INTERNAL_SERVER_ERROR);

        output.end("HTTP fixture failed");
      }
    );
  });

  await once(server.listen(0, LOOPBACK), "listening");

  const address = server.address();

  if (address === null || typeof address === "string") {
    server.close();

    throw new Error("HTTP fixture did not bind a loopback port");
  }

  const origin = `http://${LOOPBACK}:${address.port}`;

  return {
    origin,
    assertHealthy() {
      if (failures.length > 0) {
        const failed = failures.splice(0);

        throw new AggregateError(
          failed.map(({ error }) => error),
          `HTTP fixture requests failed: ${failed.map(({ request }) => request).join(", ")}`
        );
      }
    },
    async close() {
      const closed = once(server, "close");

      server.close();

      server.closeAllConnections();

      await closed;
    },
  };
};

export type { HttpHandler };

export { serveLoopback };
