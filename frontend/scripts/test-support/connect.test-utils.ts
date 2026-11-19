import { env as processEnv } from "node:process";
import {
  create,
  type DescMessage,
  type DescMethodUnary,
  fromJson,
  type JsonValue,
  type MessageInitShape,
  type MessageShape,
  toJson,
} from "@bufbuild/protobuf";
import { afterAll, afterEach } from "@rstest/core";
import { z } from "zod";
import { type HttpHandler, serveLoopback } from "./loopback-http.test-utils";

const HTTP_NO_CONTENT = 204;
const ALLOW_ORIGIN = "Access-Control-Allow-Origin";

type RpcHandler = readonly [path: string, handler: HttpHandler];

const handlers = new Map<string, HttpHandler>();
const server = await serveLoopback(async (request) => {
  const path = new URL(request.url).pathname;
  const reply = handlers.get(path);
  if (reply !== undefined && request.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        [ALLOW_ORIGIN]: "*",
        "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers":
          request.headers.get("Access-Control-Request-Headers") ?? "",
      },
      status: HTTP_NO_CONTENT,
    });
  }
  if (request.method !== "POST" || reply === undefined) {
    throw new Error(`Unhandled RPC: ${request.method} ${path}`);
  }
  const response = await reply(request);
  response.headers.set(ALLOW_ORIGIN, "*");
  return response;
});

processEnv["PUBLIC_API_BASE_URL"] = server.origin;
afterEach(() => {
  handlers.clear();
  server.assertHealthy();
});
afterAll(async () => {
  try {
    await server.close();
  } finally {
    processEnv["PUBLIC_API_BASE_URL"] = "";
  }
});

function registerRpcHandlers(...entries: RpcHandler[]) {
  for (const [path, reply] of entries) {
    handlers.set(path, reply);
  }
}

function respondToRpc(method: DescMethodUnary, reply: HttpHandler) {
  return [
    `/${method.parent.typeName}/${method.name}`,
    reply,
  ] as const satisfies RpcHandler;
}

function rpcJson(body: JsonValue, status = 200) {
  return Response.json(body, { status });
}

function unaryRpc<I extends DescMessage, O extends DescMessage>(
  method: DescMethodUnary<I, O>,
  reply: (
    input: MessageShape<I>,
    request: Request
  ) => MessageInitShape<O> | Promise<MessageInitShape<O>>
) {
  return respondToRpc(method, async (request) => {
    const json = z.json().parse(await request.json());
    const input = fromJson(method.input, json);
    const output = create(method.output, await reply(input, request));
    return rpcJson(toJson(method.output, output));
  });
}

export { registerRpcHandlers, respondToRpc, rpcJson, unaryRpc };
