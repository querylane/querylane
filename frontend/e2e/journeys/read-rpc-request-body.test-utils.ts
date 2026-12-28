import { z } from "zod";

const rpcRequestBodySchema = z.looseObject({
  name: z.string().optional(),
  parent: z.string().optional(),
  pageToken: z.string().optional(),
});

const readRpcRequestBody = (value: unknown) =>
  rpcRequestBodySchema.parse(value);

export { readRpcRequestBody };
