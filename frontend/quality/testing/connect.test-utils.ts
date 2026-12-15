import type {
  DescMessage,
  DescMethod,
  DescMethodUnary,
  JsonValue,
  MessageInitShape,
  MessageShape,
} from "@bufbuild/protobuf";
import { create, fromJson, toJson } from "@bufbuild/protobuf";
import { afterAll, afterEach } from "@rstest/core";
import { z } from "zod";
import type { HttpHandler } from "./loopback-http.test-utils";
import { serveLoopback } from "./loopback-http.test-utils";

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

const rpcOrigin = server.origin;

afterEach(() => {
  handlers.clear();

  server.assertHealthy();
});

afterAll(async () => {
  await server.close();
});

const registerRpcHandlers = (...entries: RpcHandler[]) => {
  for (const [path, reply] of entries) {
    handlers.set(path, reply);
  }
};

const respondToRpc = (method: DescMethod, reply: HttpHandler) =>
  [
    `/${method.parent.typeName}/${method.name}`,
    reply,
  ] as const satisfies RpcHandler;

const rpcJson = (body: JsonValue, status = 200) =>
  Response.json(body, { status });

const unaryRpc = <I extends DescMessage, O extends DescMessage>(
  method: DescMethodUnary<I, O>,
  reply: (
    input: MessageShape<I>,
    request: Request
  ) => MessageInitShape<O> | Promise<MessageInitShape<O>>
) =>
  respondToRpc(method, async (request) => {
    const json = z.json().parse(await request.json());

    const input = fromJson(method.input, json);

    const output = create(method.output, await reply(input, request));

    return rpcJson(toJson(method.output, output));
  });

export { registerRpcHandlers, respondToRpc, rpcJson, rpcOrigin, unaryRpc };
