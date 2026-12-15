import type {
  DescMethodUnary,
  DescService,
  JsonValue,
} from "@bufbuild/protobuf";
import { fromJson, isMessage, toJson } from "@bufbuild/protobuf";
import type { ServiceImpl } from "@connectrpc/connect";
import { ConnectError } from "@connectrpc/connect";
import {
  codeToHttpStatus,
  errorToJson,
} from "@connectrpc/connect/protocol-connect";
import type { Page } from "playwright/test";
import { z } from "zod";
import { mockRpcResponse } from "../journeys/rpc-network.test-utils";

const CONNECT_ENVELOPE_HEADER_BYTES = 5;
const END_STREAM_FLAG = 0b10;

const connectStreamResponse = (messages: JsonValue[], error?: ConnectError) => {
  const endStream = error ? { error: errorToJson(error, undefined) } : {};

  const envelopes = [...messages, endStream].map((message, index) => {
    const payload = Buffer.from(JSON.stringify(message));

    const envelope = Buffer.alloc(
      CONNECT_ENVELOPE_HEADER_BYTES + payload.length
    );

    envelope.writeUInt8(index === messages.length ? END_STREAM_FLAG : 0, 0);

    envelope.writeUInt32BE(payload.length, 1);

    payload.copy(envelope, CONNECT_ENVELOPE_HEADER_BYTES);

    return envelope;
  });

  return new Response(Uint8Array.from(Buffer.concat(envelopes)), {
    headers: { "Content-Type": "application/connect+json" },
  });
};

type UnaryImpl = (request: unknown) => unknown;

const isUnaryImpl = (value: unknown): value is UnaryImpl =>
  typeof value === "function";

export const serveService = async <S extends DescService>(
  page: Page,
  service: S,
  implementation: Partial<ServiceImpl<S>>
) => {
  const methods: readonly DescMethodUnary[] = service.methods.filter(
    (method): method is DescMethodUnary => method.methodKind === "unary"
  );

  const handlers = new Map(
    Object.entries(implementation).filter(([, impl]) => isUnaryImpl(impl))
  );

  await Promise.all(
    methods.map(async (method) => {
      const impl = handlers.get(method.localName);

      if (!isUnaryImpl(impl)) {
        return;
      }

      await mockRpcResponse(
        page,
        `${service.typeName}/${method.name}`,
        async (body) => {
          const request = fromJson(method.input, z.json().parse(body));

          try {
            const response = await impl(request);

            if (!isMessage(response, method.output)) {
              throw new Error(
                `${service.typeName}/${method.name} must return ${method.output.typeName}`
              );
            }

            return Response.json(toJson(method.output, response));
          } catch (error) {
            if (!(error instanceof ConnectError)) {
              throw error;
            }

            return Response.json(errorToJson(error, undefined), {
              status: codeToHttpStatus(error.code),
            });
          }
        }
      );
    })
  );
};

export { connectStreamResponse };
