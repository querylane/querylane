import type { Page } from "playwright/test";
import {
  type HttpHandler,
  serveLoopback,
} from "../../scripts/test-support/loopback-http.test-utils";
import { e2eEnv } from "../env";
import { shouldGuardApiRequest } from "./api-request-policy.test-utils";
import { readRpcRequestBody } from "./read-rpc-request-body.test-utils";

const REGEXP_METACHARACTERS = /[.*+?^${}()|[\]\\]/gu;
const GITHUB_API_ORIGIN = "https://api.github.com";
const STAR_COUNT_PATH = "/github-stars";
const STAR_COUNT = 1200;

interface ScenarioHandler {
  once: boolean;
  path: RegExp;
  reply: HttpHandler;
}

async function startRpcFixture(page: Page) {
  const handlers: ScenarioHandler[] = [];
  const server = await serveLoopback((request) => {
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path === STAR_COUNT_PATH) {
      return Response.json({ stargazers_count: STAR_COUNT });
    }

    const index = handlers.findIndex((entry) => entry.path.test(path));
    const handler = handlers[index];
    if (request.method !== "POST" || handler === undefined) {
      throw new Error(`Unhandled Querylane RPC: ${request.method} ${path}`);
    }
    if (handler.once) {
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
            apiBaseUrl: e2eEnv.QUERYLANE_API_URL ?? "http://localhost:8080",
            headers: request.headers(),
            method: request.method(),
            url: request.url(),
          })
        )
      ) {
        await route.continue();
        return;
      }

      const destination = new URL(server.origin);
      destination.pathname = isGitHubApi ? STAR_COUNT_PATH : url.pathname;
      destination.search = url.search;
      const response = await route.fetch({
        url: destination.href,
        maxRedirects: 0,
      });
      try {
        await route.fulfill({ response });
      } finally {
        await response.dispose();
      }
    });
  } catch (error) {
    await server.close();
    throw error;
  }

  return { handlers, server };
}

const fixtures = new WeakMap<Page, ReturnType<typeof startRpcFixture>>();

async function installRpcFixture(page: Page) {
  const starting = startRpcFixture(page);
  fixtures.set(page, starting);
  const { server } = await starting;
  return async () => {
    fixtures.delete(page);
    await server.close();
    server.assertHealthy();
  };
}

type RpcResolver = (
  request: Record<string, unknown>
) => Response | Promise<Response>;

function rpcPath(method: string) {
  const escapedMethod = method.replaceAll(REGEXP_METACHARACTERS, "\\$&");
  return new RegExp(`(?:\\.|/)${escapedMethod}$`, "u");
}

async function registerRpc(
  page: Page,
  method: string,
  { reply, once = false }: { reply: HttpHandler; once?: boolean }
) {
  const fixture = fixtures.get(page);
  if (fixture === undefined) {
    throw new Error(
      "RPC fixtures require the Querylane Playwright test fixture"
    );
  }
  const { handlers } = await fixture;
  handlers.unshift({ path: rpcPath(method), once, reply });
}

function mockRpcStream(
  page: Page,
  method: string,
  { once = false, respond }: { once?: boolean; respond: HttpHandler }
) {
  return registerRpc(page, method, { reply: respond, once });
}

function mockRpcResponse(page: Page, method: string, respond: RpcResolver) {
  return registerRpc(page, method, {
    reply: async (request) =>
      await respond(readRpcRequestBody(await request.json())),
  });
}

function waitForRpc(
  page: Page,
  method: string,
  matches: (body: Record<string, unknown>) => boolean = () => true
) {
  const path = rpcPath(method);
  return page
    .waitForRequest(
      (request) =>
        request.method() === "POST" &&
        path.test(new URL(request.url()).pathname) &&
        matches(readRpcRequestBody(request.postDataJSON()))
    )
    .then((request) => readRpcRequestBody(request.postDataJSON()));
}

function mockRpc(page: Page, method: string, body: Record<string, unknown>) {
  return mockRpcResponse(page, method, () => Response.json(body));
}

function mockRpcWith(
  page: Page,
  method: string,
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
  method: string;
  message: string;
  code?: string;
  status?: number;
  once?: boolean;
}) {
  return registerRpc(page, method, {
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
