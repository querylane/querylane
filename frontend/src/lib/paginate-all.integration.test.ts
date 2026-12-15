import { createClient } from "@connectrpc/connect";
import { expect, test } from "@rstest/core";
import { transport } from "@/lib/rpc/transport";
import { SchemaService } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import {
  registerRpcHandlers,
  unaryRpc,
} from "../../quality/testing/connect.test-utils";
import { paginateAll, paginateUpTo } from "./paginate-all";

const client = createClient(SchemaService, transport);
const { listSchemas } = SchemaService.method;

const load = async (pageToken = "") =>
  await client.listSchemas({
    parent: "instances/production/databases/orders",
    pageSize: 2,
    pageToken,
  });

const names = (page: Awaited<ReturnType<typeof load>>) =>
  page.schemas.map((schema) => schema.displayName);

test("rejects a repeated server token instead of returning a partial catalog", async () => {
  const tokens: string[] = [];

  registerRpcHandlers(
    unaryRpc(listSchemas, ({ pageToken }) => {
      tokens.push(pageToken);

      return { schemas: [{ displayName: "public" }], nextPageToken: "stuck" };
    })
  );

  await expect(paginateAll(load, names)).rejects.toThrow(
    "pagination returned a repeated next page token"
  );

  expect(tokens).toEqual(["", "stuck"]);
});

test("forwards the opaque cursor and stops on the cap without a third request", async () => {
  const tokens: string[] = [];

  registerRpcHandlers(
    unaryRpc(listSchemas, ({ pageToken }) => {
      tokens.push(pageToken);

      return pageToken === ""
        ? {
            schemas: [{ displayName: "public" }, { displayName: "billing" }],
            nextPageToken: "page+2=",
          }
        : {
            schemas: [{ displayName: "archive" }, { displayName: "admin" }],
            nextPageToken: "next",
          };
    })
  );

  const result = await paginateUpTo(3, load, names);

  expect(tokens).toEqual(["", "page+2="]);
  expect(result.items).toEqual(["public", "billing", "archive"]);
  expect(result.truncated).toBe(true);
  expect(result.lastResponse.nextPageToken).toBe("next");
});

test("distinguishes a complete final page from truncation within it", async () => {
  registerRpcHandlers(
    unaryRpc(listSchemas, () => ({
      schemas: [{ displayName: "public" }, { displayName: "billing" }],
    }))
  );

  const complete = await paginateUpTo(2, load, names);

  const partial = await paginateUpTo(1, load, names);

  expect(complete.items).toEqual(["public", "billing"]);
  expect(complete.truncated).toBe(false);
  expect(partial.items).toEqual(["public"]);
  expect(partial.truncated).toBe(true);
});
