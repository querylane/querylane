import {
  headerContentType,
  headerProtocolVersion,
  parseContentType,
  protocolVersion,
} from "@connectrpc/connect/protocol-connect";
import type { Page, Route } from "playwright/test";
import {
  type HttpHandler,
  serveLoopback,
} from "../../quality/testing/loopback-http.test-utils";
import { e2eEnv } from "../env";
import { shouldGuardApiRequest } from "./api-request-policy.test-utils";
import { readRpcRequestBody } from "./read-rpc-request-body.test-utils";

const apiBase = new URL(
  e2eEnv.PUBLIC_API_BASE_URL ??
    e2eEnv.QUERYLANE_API_URL ??
    "http://localhost:8080"
);

type RpcMethod = `${string}/${string}`;

const GITHUB_API_ORIGIN = "https://api.github.com";
const STAR_COUNT_PATH = "/github-stars";
const STAR_COUNT = 1200;

interface ScenarioHandler {
  once?: boolean;
  path: string;
  reply: HttpHandler;
  stream: boolean;
}

function assertConnectRequest(request: Request, handler: ScenarioHandler) {
  const media = parseContentType(request.headers.get(headerContentType));

  if (
    request.headers.get(headerProtocolVersion) !== protocolVersion ||
    media?.stream !== handler.stream ||
    media.binary
  ) {
    const kind = handler.stream ? "streaming" : "unary";

    throw new Error(`Expected Connect v1 ${kind} JSON for ${handler.path}`);
  }
}

async function forwardRpc(route: Route, destination: URL) {
  const response = await route.fetch({
    url: destination.href,
    maxRedirects: 0,
  });

  try {
    await route.fulfill({ response });
  } finally {
    await response.dispose();
  }
}

async function startRpcFixture(page: Page) {
  const inFlight = new Set<Promise<void>>();
  let stopping = false;
  const handlers: ScenarioHandler[] = [];

  const server = await serveLoopback((request) => {
    const path = new URL(request.url).pathname;

    if (request.method === "GET" && path === STAR_COUNT_PATH) {
      return Response.json({ stargazers_count: STAR_COUNT });
    }

    const index = handlers.findIndex((entry) => path.endsWith(entry.path));
    const handler = handlers[index];

    if (request.method !== "POST" || handler === undefined) {
      throw new Error(`Unhandled Querylane RPC: ${request.method} ${path}`);
    }

    assertConnectRequest(request, handler);

    if (handler.once === true) {
      handlers.splice(index, 1);
    }

    return handler.reply(request);
  });

  try {
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const isGitHubApi = url.origin === GITHUB_API_ORIGIN;

      if (
        !(
          isGitHubApi ||
          shouldGuardApiRequest({
            apiOrigin: apiBase.origin,
            headers: request.headers(),
            method: request.method(),
            url,
          })
        )
      ) {
        await route.continue();

        return;
      }

      if (stopping) {
        await route.abort();

        return;
      }

      const destination = new URL(server.origin);

      destination.pathname = isGitHubApi ? STAR_COUNT_PATH : url.pathname;
      destination.search = url.search;

      const forwarded = forwardRpc(route, destination);

      inFlight.add(forwarded);

      try {
        await forwarded;
      } finally {
        inFlight.delete(forwarded);
      }
    });
  } catch (error) {
    await server.close();

    throw error;
  }

  return {
    handlers,
    async close() {
      stopping = true;

      try {
        await Promise.all(inFlight);
      } finally {
        await server.close();

        server.assertHealthy();
      }
    },
  };
}

const fixtures = new WeakMap<Page, ReturnType<typeof startRpcFixture>>();

async function installRpcFixture(page: Page) {
  const starting = startRpcFixture(page);

  fixtures.set(page, starting);

  const fixture = await starting;

  return async () => {
    fixtures.delete(page);

    await fixture.close();
  };
}

type RpcResolver = (
  request: Record<string, unknown>
) => Response | Promise<Response>;

function rpcPathSuffix(method: RpcMethod) {
  const name = method.includes(".")
    ? method
    : `querylane.console.v1alpha1.${method}`;

  return `/${name}`;
}

async function registerRpc(
  page: Page,
  method: RpcMethod,
  handler: Omit<ScenarioHandler, "path">
) {
  const fixture = fixtures.get(page);

  if (fixture === undefined) {
    throw new Error(
      "RPC fixtures require the Querylane Playwright test fixture"
    );
  }

  const { handlers } = await fixture;

  handlers.unshift({ ...handler, path: rpcPathSuffix(method) });
}

function mockRpcStream(
  page: Page,
  method: RpcMethod,
  { respond }: { respond: HttpHandler }
) {
  return registerRpc(page, method, {
    stream: true,
    reply: respond,
  });
}

function mockRpcResponse(page: Page, method: RpcMethod, respond: RpcResolver) {
  return registerRpc(page, method, {
    stream: false,
    reply: async (request) =>
      await respond(readRpcRequestBody(await request.json())),
  });
}

function waitForRpc(
  page: Page,
  method: RpcMethod,
  matches: (body: Record<string, unknown>) => boolean = () => true
) {
  const path = rpcPathSuffix(method);

  return page
    .waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname.endsWith(path) &&
        matches(readRpcRequestBody(request.postDataJSON()))
    )
    .then((request) => readRpcRequestBody(request.postDataJSON()));
}

function mockRpc(page: Page, method: RpcMethod, body: Record<string, unknown>) {
  return mockRpcResponse(page, method, () => Response.json(body));
}

function mockRpcWith(
  page: Page,
  method: RpcMethod,
  respond: (request: Record<string, unknown>) => Record<string, unknown>
) {
  return mockRpcResponse(page, method, (request) =>
    Response.json(respond(request))
  );
}

function mockRpcError({
  page,
  method,
  message,
  code = "internal",
  status = 500,
  once = false,
}: {
  page: Page;
  method: RpcMethod;
  message: string;
  code?: string;
  status?: number;
  once?: boolean;
}) {
  return registerRpc(page, method, {
    stream: false,
    reply: () => Response.json({ code, message }, { status }),
    once,
  });
}

export {
  installRpcFixture,
  mockRpc,
  mockRpcError,
  mockRpcResponse,
  mockRpcStream,
  mockRpcWith,
  waitForRpc,
};
