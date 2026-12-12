import { create as createProto } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { page } from "@rstest/browser";
import { beforeEach, expect, rs, test } from "@rstest/core";
import * as actualReactQuery from "@tanstack/react-query" with {
  rstest: "importActual",
};
import { screen } from "@testing-library/dom";
import { ScreenshotFrame } from "@/__tests__/browser-test-utils";
import { render } from "@/__tests__/render-ui";
import { BadRequestSchema } from "@/protogen/google/rpc/error_details_pb";
import type { CreateInstancePageState } from "@/routes/new-instance-page";
import { CreateInstancePageInner } from "@/routes/new-instance-page";

// Pixels for the create instance form live in e2e/visual/onboarding.spec.ts,
// driven through the real /new-instance route.

const MANAGED_NOT_INTERNAL_STORAGE_RE = /not Querylane internal storage/u;
const NAVIGATION_FAILURE_RE = /could not open it automatically/u;
const INVALID_CONFIG_FIELD_RE = /invalid field "config"/u;
const SSL_MODE_DESCRIPTION =
  "Require TLS and verify both the trusted CA and the server hostname.";

const routeState = rs.hoisted(
  (): {
    createInstance: ReturnType<typeof rs.fn>;
    listDatabases: ReturnType<typeof rs.fn>;
    navigate: ReturnType<typeof rs.fn>;
    testInstanceConnection: ReturnType<typeof rs.fn>;
  } => ({
    createInstance: rs.fn(() =>
      Promise.resolve({
        instance: { name: "instances/prod" },
      })
    ),
    listDatabases: rs.fn(() => Promise.resolve({ databases: [] })),
    navigate: rs.fn(() => Promise.resolve(undefined)),
    testInstanceConnection: rs.fn(() => Promise.resolve({})),
  })
);

rs.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  ...Object.fromEntries([
    ["Navigate", ({ to }: { to: string }) => <div>Redirecting to {to}</div>],
  ]),
  useNavigate: () => routeState.navigate,
}));

rs.mock("@connectrpc/connect-query", () => ({
  useQuery: rs.fn(),
  useTransport: () => ({}),
}));

rs.mock("@tanstack/react-query", () => ({
  ...actualReactQuery,
  useQueryClient: () => ({
    query: routeState.listDatabases,
  }),
}));

rs.mock("@/hooks/api/console", () => ({
  usePermissions: () => ({
    can: () => true,
    isLoaded: true,
    publicDemo: false,
    unavailableReason: () => undefined,
  }),
  useConfigManagedInstancesStatus: () => ({
    isConfigManaged: false,
    isLoaded: true,
  }),
  useIsConfigManagedInstances: () => false,
}));

rs.mock("@/hooks/api/instance", () => ({
  useCreateInstanceMutation: () => ({
    isPending: false,
    mutateAsync: routeState.createInstance,
  }),
  useTestInstanceConnectionMutation: () => ({
    isPending: false,
    mutateAsync: routeState.testInstanceConnection,
  }),
}));

async function renderCreateInstance(
  initialState?: Partial<CreateInstancePageState>
) {
  await render(
    <ScreenshotFrame>
      <div
        className="w-[1120px] origin-top-left scale-90 rounded-2xl border border-border bg-background text-foreground"
        data-create-instance-visual-surface=""
        data-testid="create-instance-visual-surface"
      >
        <CreateInstancePageInner initialState={initialState} />
      </div>
    </ScreenshotFrame>
  );
}

async function fillRequiredConnectionFields() {
  await page.getByLabel("Display name").fill("Production");
  await page.getByLabel("Host").fill("localhost");
  await page.getByLabel("Default database").fill("postgres");
  await page.getByLabel("Username").fill("postgres");
  await page.getByRole("textbox", { name: "Password" }).fill("secret");
}

beforeEach(() => {
  routeState.createInstance.mockReset();
  routeState.createInstance.mockResolvedValue({
    instance: { name: "instances/prod" },
  });
  routeState.listDatabases.mockReset();
  routeState.listDatabases.mockResolvedValue({ databases: [] });
  routeState.navigate.mockReset();
  routeState.navigate.mockResolvedValue(undefined);
  routeState.testInstanceConnection.mockReset();
  routeState.testInstanceConnection.mockResolvedValue({});
});

test("create instance form keeps initial setup path visually stable", async () => {
  await renderCreateInstance();

  await expect
    .element(page.getByRole("heading", { name: "Postgres server to manage" }))
    .toBeVisible();
});

test("create instance form keeps DSN-prefilled advanced fields readable", async () => {
  await renderCreateInstance({
    formNotice: null,
    formState: {
      database: "warehouse",
      displayName: "Production analytics writer",
      host: "analytics-writer.internal.querylane.test",
      instanceId: "",
      labels: [
        { id: "label-environment", key: "environment", value: "production" },
      ],
      password: "secret",
      port: "6543",
      sslMode: "verify-full",
      sslNegotiation: "postgres",
      username: "reporter",
    },
    isTesting: false,
    showAdvanced: true,
    testResult: null,
  });

  await expect
    .element(page.getByRole("heading", { name: "Postgres server to manage" }))
    .toBeVisible();
  await expect
    .element(page.getByText(MANAGED_NOT_INTERNAL_STORAGE_RE))
    .toBeVisible();

  await expect
    .element(page.getByLabel("Host"))
    .toHaveValue("analytics-writer.internal.querylane.test");
  await expect.element(page.getByText("verify-full").first()).toBeVisible();
  await expect.element(page.getByText("Labels")).toBeVisible();
});

test("create instance form warns about DSN parameters it cannot apply", async () => {
  await renderCreateInstance();

  await page
    .getByLabel("Connection string")
    .fill(
      "postgresql://postgres:secret@[2001:db8::1]/postgres?sslmode=require&channel_binding=require"
    );
  await page.getByRole("button", { name: "Apply DSN" }).click();

  await expect.element(page.getByLabel("Host")).toHaveValue("2001:db8::1");
  await expect
    .element(
      page
        .getByLabel("SSL mode")
        .locator('[data-querylane-slot="ssl-mode-icon"][data-mode="require"]')
    )
    .toBeAttached();
  await expect
    .element(page.getByRole("status"))
    .toContainText("DSN parameters not applied: channel_binding.");

  await page
    .getByLabel("Connection string")
    .fill("postgres://postgres:secret@localhost/postgres");
  await expect
    .element(page.getByRole("status"))
    .toContainText("DSN parameters not applied: channel_binding.");
});

test("create instance SSL mode menu keeps descriptions readable", async () => {
  await renderCreateInstance();

  await page.getByLabel("SSL mode").click();
  await expect.element(page.getByText(SSL_MODE_DESCRIPTION)).toBeVisible();

  const popup = document.querySelector(
    '[data-querylane-slot="select-content"][data-open]'
  );
  const description = screen.getByText(SSL_MODE_DESCRIPTION);

  expect(popup).toBeInstanceOf(HTMLElement);
  expect(description).toBeInstanceOf(HTMLElement);

  if (!(popup instanceof HTMLElement)) {
    throw new TypeError("SSL mode menu did not open.");
  }

  // The popper-positioned menu zooms in on open; measure at its final size.
  await Promise.all(
    popup.getAnimations().map((animation) => animation.finished)
  );

  const popupRect = popup.getBoundingClientRect();
  const descriptionRect = description.getBoundingClientRect();

  expect(popupRect.width).toBeGreaterThanOrEqual(350);
  expect(descriptionRect.right).toBeLessThanOrEqual(popupRect.right - 28);
});

test("create instance SSL mode shows icons in the trigger and menu", async () => {
  await renderCreateInstance();

  await expect
    .element(page.getByRole("heading", { name: "Postgres server to manage" }))
    .toBeVisible();

  const trigger = screen.getByLabelText("SSL mode");
  expect(
    trigger.querySelector(
      '[data-querylane-slot="ssl-mode-icon"][data-mode="prefer"]'
    )
  ).toBeInstanceOf(SVGSVGElement);

  await page.getByLabel("SSL mode").click();
  await expect.element(page.getByText(SSL_MODE_DESCRIPTION)).toBeVisible();

  const renderedModes = [
    ...document.querySelectorAll('[data-querylane-slot="ssl-mode-icon"]'),
  ].map((icon) => icon.getAttribute("data-mode"));

  expect(new Set(renderedModes)).toEqual(
    new Set([
      "disable",
      "allow",
      "prefer",
      "require",
      "verify-ca",
      "verify-full",
    ])
  );
});

test("connection test validation prevents invisible bad submits", async () => {
  await renderCreateInstance();

  await page.getByRole("button", { name: "Test connection" }).click();

  await expect
    .element(page.getByText("Display name is required."))
    .toBeVisible();
});

test("connection test validation shows per-field errors and focuses first invalid field", async () => {
  await renderCreateInstance();

  await page.getByRole("button", { name: "Test connection" }).click();

  await expect
    .element(page.getByText("Display name is required."))
    .toBeVisible();
  await expect.element(page.getByText("Host is required.")).toBeVisible();
  await expect.element(page.getByText("Password is required.")).toBeVisible();
  await expect.element(page.getByLabel("Display name")).toBeFocused();
});

test("new instance creation is gated on successful connection test", async () => {
  await renderCreateInstance();

  const createButton = page.getByRole("button", { name: "Create instance" });
  await expect.element(createButton).toBeDisabled();
  await createButton.hover();
  await expect
    .element(
      page
        .getByText("Test this connection before creating the instance.")
        .last()
    )
    .toBeVisible();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();

  expect(routeState.testInstanceConnection).toHaveBeenCalledWith(
    expect.objectContaining({
      config: expect.objectContaining({
        database: "postgres",
        host: "localhost",
        password: "secret",
        port: 5432,
        username: "postgres",
      }) as unknown,
    })
  );
  expect(routeState.createInstance).not.toHaveBeenCalled();
  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeEnabled();

  await page.getByRole("button", { name: "Create instance" }).click();

  expect(routeState.createInstance).toHaveBeenCalledWith(
    expect.objectContaining({ validateOnly: false })
  );
});

test("new instance creation navigates without waiting for database discovery", async () => {
  let resolveDatabases!: () => void;
  routeState.listDatabases.mockImplementationOnce(
    async () =>
      await new Promise((resolve) => {
        resolveDatabases = () => {
          resolve({ databases: [] });
        };
      })
  );
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();
  await page.getByRole("button", { name: "Create instance" }).click();

  await expect.poll(() => routeState.navigate.mock.calls.length).toBe(1);
  expect(routeState.navigate).toHaveBeenCalledWith({
    params: { databaseId: "postgres", instanceId: "prod" },
    search: {},
    to: "/instances/$instanceId/databases/$databaseId/explorer",
  });

  resolveDatabases();
});

test("new instance creation stays disabled until success navigation completes", async () => {
  let finishNavigation!: () => void;
  routeState.navigate.mockImplementationOnce(async () => {
    await new Promise<undefined>((resolve) => {
      finishNavigation = () => {
        resolve(undefined);
      };
    });
  });
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();
  await page.getByRole("button", { name: "Create instance" }).click();

  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeDisabled();
  expect(routeState.createInstance).toHaveBeenCalledTimes(1);

  finishNavigation();

  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeEnabled();
});

test("new instance creation shows inline feedback when success navigation fails", async () => {
  routeState.navigate.mockRejectedValueOnce(new Error("router unavailable"));
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();
  await page.getByRole("button", { name: "Create instance" }).click();

  await expect.element(page.getByText(NAVIGATION_FAILURE_RE)).toBeVisible();
  await expect.element(page.getByRole("alert")).toBeVisible();
});

test("new instance creation ignores cancelled success navigation", async () => {
  routeState.navigate.mockRejectedValueOnce(new Error("Navigation cancelled"));
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();
  await page.getByRole("button", { name: "Create instance" }).click();

  await expect
    .element(page.getByText(NAVIGATION_FAILURE_RE))
    .not.toBeAttached();
  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeEnabled();
});

test("new instance creation requires retest after connection fields change", async () => {
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeEnabled();

  await page.getByLabel("Display name").fill("Production renamed");
  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeEnabled();

  await page.getByLabel("Host").fill("db.internal");

  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeDisabled();
});

test("connection test result clears after editing connection fields", async () => {
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect.element(page.getByText("Connection successful.")).toBeVisible();
  await expect.element(page.getByRole("status")).toBeVisible();

  await page.getByLabel("Host").fill("db.internal");

  await expect
    .element(page.getByText("Connection successful."))
    .not.toBeAttached();
});

test("connection test failure keeps create blocked with inline feedback", async () => {
  routeState.testInstanceConnection.mockRejectedValueOnce(
    new Error("connection refused")
  );
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect.element(page.getByText("connection refused")).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeDisabled();
});

test("connection test failure keeps server field errors anchored to connection fields", async () => {
  routeState.testInstanceConnection.mockRejectedValueOnce(
    new ConnectError(
      "invalid CreateInstanceRequest",
      Code.InvalidArgument,
      undefined,
      [
        {
          desc: BadRequestSchema,
          value: createProto(BadRequestSchema, {
            fieldViolations: [
              {
                description:
                  "PostgreSQL is unreachable with these connection settings. Check the host and port, then try again.",
                field: "config.host",
              },
              {
                description:
                  "PostgreSQL is unreachable with these connection settings. Check the host and port, then try again.",
                field: "config.port",
              },
            ],
          }),
        },
      ]
    )
  );
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect
    .element(
      page
        .getByText(
          "PostgreSQL is unreachable with these connection settings. Check the host and port, then try again."
        )
        .first()
    )
    .toBeVisible();
  await expect.element(page.getByLabel("Host")).toBeFocused();
  await expect
    .element(page.getByLabel("Host"))
    .toHaveAttribute("aria-invalid", "true");
  await expect
    .element(page.getByLabel("Port"))
    .toHaveAttribute("aria-invalid", "true");
  await expect.element(page.getByRole("alert")).not.toBeAttached();
});

test("connection test failure shows actionable backend details", async () => {
  const connectionFailureMessage =
    "Could not connect to PostgreSQL with these settings. Check the host, port, database, username, password, and SSL mode. Details: dial tcp: lookup host: no such host";
  routeState.testInstanceConnection.mockRejectedValueOnce(
    new Error(connectionFailureMessage)
  );
  await renderCreateInstance();

  await fillRequiredConnectionFields();
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect.element(page.getByText(connectionFailureMessage)).toBeVisible();
  await expect
    .element(page.getByText(INVALID_CONFIG_FIELD_RE))
    .not.toBeAttached();
  await expect
    .element(page.getByRole("button", { name: "Create instance" }))
    .toBeDisabled();
});

test("connection test validation focuses empty advanced label keys", async () => {
  await renderCreateInstance();

  await page.getByLabel("Display name").fill("Prod");
  await page.getByLabel("Host").fill("localhost");
  await page.getByRole("textbox", { name: "Password" }).fill("secret");
  await page.getByRole("button", { name: "Show advanced options" }).click();
  await page.getByRole("button", { name: "Add label" }).click();

  await page.getByRole("button", { name: "Test connection" }).click();

  await expect
    .element(page.getByText("Label keys cannot be empty."))
    .toBeVisible();
  await expect.element(page.getByPlaceholder("Key")).toBeFocused();
  await expect
    .element(page.getByPlaceholder("Key"))
    .toHaveAttribute("aria-invalid", "true");
});

test("connection test validation expands advanced options for hidden label errors", async () => {
  await renderCreateInstance();

  await page.getByLabel("Display name").fill("Prod");
  await page.getByLabel("Host").fill("localhost");
  await page.getByRole("textbox", { name: "Password" }).fill("secret");
  await page.getByRole("button", { name: "Show advanced options" }).click();
  await page.getByRole("button", { name: "Add label" }).click();
  await page.getByRole("button", { name: "Hide advanced options" }).click();

  await page.getByRole("button", { name: "Test connection" }).click();

  await expect
    .element(page.getByText("Label keys cannot be empty."))
    .toBeVisible();
  await expect.element(page.getByPlaceholder("Key")).toBeFocused();
});

test("label edits preserve unrelated validation errors", async () => {
  await renderCreateInstance();

  await page.getByRole("button", { name: "Test connection" }).click();
  await page.getByRole("button", { name: "Show advanced options" }).click();
  await page.getByRole("button", { name: "Add label" }).click();

  await expect
    .element(page.getByText("Display name is required."))
    .toBeVisible();
  await expect.element(page.getByText("Host is required.")).toBeVisible();
});
