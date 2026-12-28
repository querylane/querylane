import { TransportProvider } from "@connectrpc/connect-query";
import { expect, test } from "@rstest/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/forms/field/field";
import { SqlSchemaSelect } from "@/features/sql-workbench/catalog/schema-select";
import { transport } from "@/lib/rpc/transport";
import { UnexpectedResponseError } from "@/lib/rpc/unexpected-response";
import { SchemaService } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import {
  registerRpcHandlers,
  respondToRpc,
  rpcJson,
  unaryRpc,
} from "../../../../quality/testing/connect.test-utils";
import { consumeObservedConsoleError } from "../../../../test.console-guard";

const DEFAULT_SCHEMA_NAME = /^Default schema/u;
const SEARCH_NAME = "Search schemas…";
const { listSchemas } = SchemaService.method;

const SchemaPickerFixture = ({
  databaseId = "appdb",
  disabled = false,
  invalid = false,
  onChange,
}: {
  databaseId?: string;
  disabled?: boolean;
  invalid?: boolean;
  onChange?: (schema: string | undefined) => void;
}) => {
  const [value, setValue] = useState<string | undefined>();

  const select = (next: string | undefined) => {
    setValue(next);

    onChange?.(next);
  };

  return (
    <TransportProvider transport={transport}>
      <Field disabled={disabled} invalid={invalid} name="schema">
        <FieldLabel>Default schema</FieldLabel>
        <FieldDescription>
          Resolve unqualified table names in this tab.
        </FieldDescription>
        <SqlSchemaSelect
          databaseId={databaseId}
          instanceId="production"
          onChange={select}
          value={value}
        />
      </Field>
    </TransportProvider>
  );
};

const picker = (
  props: React.ComponentProps<typeof SchemaPickerFixture> = {}
) => <SchemaPickerFixture {...props} />;

const openPicker = () => {
  fireEvent.click(screen.getByRole("button", { name: DEFAULT_SCHEMA_NAME }));
};

const changeSearch = (value: string) => {
  fireEvent.input(screen.getByRole("combobox", { name: SEARCH_NAME }), {
    target: { value },
  });
};

const schema = (displayName: string) => ({
  schemas: [{ displayName, name: `schemas/${displayName}` }],
});

const createPendingSession = () => {
  const started = Promise.withResolvers<string>();
  const aborted: PromiseWithResolvers<void> = Promise.withResolvers();
  const response = Promise.withResolvers<ReturnType<typeof schema>>();

  return {
    aborted: aborted.promise,
    respond: response.resolve,
    started: started.promise,
    async handle(input: string, request: Request) {
      request.signal.addEventListener(
        "abort",
        () => {
          aborted.resolve();
        },
        { once: true }
      );

      started.resolve(input);

      return await response.promise;
    },
  };
};

test("the schema control inherits its field label, description, invalid and disabled states", () => {
  render(picker({ disabled: true, invalid: true }));

  const trigger = screen.getByRole("button", { name: DEFAULT_SCHEMA_NAME });

  expect(trigger.hasAttribute("disabled")).toBe(true);
  expect(trigger.getAttribute("aria-invalid")).toBe("true");

  expect(trigger.getAttribute("aria-describedby")?.split(" ")).toContain(
    screen.getByText("Resolve unqualified table names in this tab.").id
  );

  expect(trigger.getAttribute("aria-labelledby")?.split(" ")).toContain(
    screen.getByText("Default schema", { selector: "label" }).id
  );

  fireEvent.click(trigger);

  expect(screen.queryByRole("combobox", { name: SEARCH_NAME })).toBeNull();
});

test("retrying a failed schema search preserves its query and picks the result", async () => {
  const unavailableStatus = 503;
  const unavailablePage = "<html>Service unavailable</html>";
  const unavailableRequest = Promise.withResolvers<string>();
  let searched = false;
  const selected: (string | undefined)[] = [];
  const filters: string[] = [];

  registerRpcHandlers(
    respondToRpc(listSchemas, async (request) => {
      const body: unknown = await request.json();

      const filter =
        typeof body === "object" && body !== null && "filter" in body
          ? String(body.filter)
          : "";

      filters.push(filter);

      if (!filter) {
        return rpcJson(schema("public"));
      }

      if (!searched) {
        searched = true;

        unavailableRequest.resolve(request.url);

        return new Response(unavailablePage, {
          headers: { "Content-Type": "text/html" },
          status: unavailableStatus,
        });
      }

      return rpcJson(schema("sales"));
    })
  );

  render(
    picker({
      onChange(value) {
        selected.push(value);
      },
    })
  );

  openPicker();

  await screen.findByRole("option", { name: "public" });

  changeSearch("sales");

  const retry = await screen.findByRole("button", {
    name: "Retry schema search",
  });

  expect(
    screen.getByRole("status", { name: "Schema search status" }).textContent
  ).toContain("Couldn't load schemas.");

  const url = await unavailableRequest.promise;

  expect(
    consumeObservedConsoleError(
      (value) =>
        value instanceof UnexpectedResponseError &&
        value.info.kind === "server" &&
        value.info.status === unavailableStatus &&
        value.info.url === url &&
        value.info.bodySnippet === unavailablePage
    )
  ).toBe(true);

  fireEvent.click(retry);

  fireEvent.click(await screen.findByRole("option", { name: "sales" }));

  expect(
    screen.getByRole("button", { name: DEFAULT_SCHEMA_NAME }).textContent
  ).toBe("sales");

  expect(screen.queryByRole("combobox", { name: SEARCH_NAME })).toBeNull();
  expect(selected).toEqual(["sales"]);
  expect(filters).toEqual(["", 'name:"sales"', 'name:"sales"']);
});

test("new search text cancels the previous HTTP request and shows only the new result", async () => {
  const old = createPendingSession();
  const latest = createPendingSession();

  registerRpcHandlers(
    unaryRpc(
      listSchemas,
      async (input, request) =>
        await (input.filter ? latest : old).handle(input.filter, request)
    )
  );

  try {
    render(picker());

    openPicker();

    await expect(old.started).resolves.toBe("");

    changeSearch('sales"team');

    await old.aborted;

    await expect(latest.started).resolves.toBe('name:"sales\\"team"');

    old.respond(schema("old result"));

    latest.respond(schema("sales"));

    expect(await screen.findByRole("option", { name: "sales" })).toBeTruthy();

    expect(screen.queryByRole("option", { name: "old result" })).toBeNull();
  } finally {
    old.respond(schema("old result"));

    latest.respond(schema("sales"));
  }
});

test("closing, disabling, changing database and unmounting cancel popup requests", async () => {
  const closed = createPendingSession();
  const disabled = createPendingSession();
  const databaseChanged = createPendingSession();
  const unmounted = createPendingSession();
  const sessions = [closed, disabled, databaseChanged, unmounted];
  let nextSession = 0;

  registerRpcHandlers(
    unaryRpc(listSchemas, async (input, request) => {
      const session = sessions[nextSession];

      if (session === undefined) {
        throw new Error("Unexpected schema search");
      }

      nextSession += 1;

      return await session.handle(input.parent, request);
    })
  );

  const view = render(picker());

  try {
    openPicker();

    await closed.started;

    fireEvent.keyDown(screen.getByRole("combobox", { name: SEARCH_NAME }), {
      key: "Escape",
    });

    await closed.aborted;

    openPicker();

    await disabled.started;

    view.rerender(picker({ disabled: true }));

    await disabled.aborted;

    expect(
      screen
        .getByRole("button", { name: DEFAULT_SCHEMA_NAME })
        .hasAttribute("disabled")
    ).toBe(true);

    view.rerender(picker());

    openPicker();

    await expect(databaseChanged.started).resolves.toBe(
      "instances/production/databases/appdb"
    );

    view.rerender(picker({ databaseId: "reporting" }));

    await databaseChanged.aborted;

    expect(screen.queryByRole("combobox", { name: SEARCH_NAME })).toBeNull();

    openPicker();

    await expect(unmounted.started).resolves.toBe(
      "instances/production/databases/reporting"
    );

    view.unmount();

    await unmounted.aborted;
  } finally {
    for (const session of sessions) {
      session.respond(schema("old result"));
    }
  }
});
