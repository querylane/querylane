import { afterEach, expect, rs, test } from "@rstest/core";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { z } from "zod/mini";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as navigationErrorsActual from "@/lib/navigation-errors" with {
  rstest: "importActual",
};
import { handleNavigationError } from "@/lib/navigation-errors";
import { handleAsyncAction } from "@/lib/ui-action";
import { useUrlTableSearch, useUrlTableSorting } from "@/lib/url-search-state";
import { actSynchronous } from "@/test/async-act";

rs.mock("@/lib/navigation-errors", () => ({
  ...navigationErrorsActual,
  handleNavigationError: rs.fn(),
}));

function SearchProbe({
  observe,
  observeFlush,
}: {
  observe: (promise: Promise<void>) => void;
  observeFlush: (promise: Promise<boolean>) => void;
}) {
  const [draft, setDraft, flush] = useUrlTableSearch(
    "/instances/$instanceId/",
    { debounce: true }
  );
  const [, setSorting] = useUrlTableSorting(
    "/instances/$instanceId/",
    "databases"
  );
  return (
    <>
      <Input
        aria-label="Search"
        onBlur={() => {
          handleAsyncAction(flush)();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            handleAsyncAction(flush)();
          }
        }}
        onValueChange={(value) => {
          observe(setDraft(value));
        }}
        value={draft}
      />
      <Button
        onClick={() => {
          observeFlush(flush());
        }}
      >
        Continue
      </Button>
      <Button
        onClick={() => {
          handleAsyncAction(setDraft)("");
        }}
      >
        Clear
      </Button>
      <Button
        onClick={() => {
          setSorting([{ desc: true, id: "owner" }]);
        }}
      >
        Sort
      </Button>
    </>
  );
}

async function setup(
  observe: (promise: Promise<void>) => void = () => undefined,
  observeFlush: (promise: Promise<boolean>) => void = () => undefined
) {
  const root = createRootRoute({ component: Outlet });
  const layout = createRoute({
    getParentRoute: () => root,
    path: "instances/$instanceId",
    component: Outlet,
  });
  const route = createRoute({
    getParentRoute: () => layout,
    path: "/",
    validateSearch: z.object({
      q: z.optional(z.string()),
      sort: z.optional(z.string()),
      tab: z.optional(z.string()),
    }),
    component: () => (
      <SearchProbe observe={observe} observeFlush={observeFlush} />
    ),
  });
  const history = createMemoryHistory({
    initialEntries: [
      "/instances/local/?q=before&tab=details#table",
      "/instances/local/?q=start&tab=details#table",
    ],
  });
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([route])]),
    history,
  });
  await router.load();
  const view = render(<RouterProvider router={router} />);
  await screen.findByRole("textbox", { name: "Search" });
  return { history, router, ...view };
}

afterEach(() => {
  cleanup();
  rs.useRealTimers();
  rs.clearAllMocks();
});

test("typing is immediate but URL publication is debounced, preserving neighboring search and hash", async () => {
  const { router } = await setup();
  rs.useFakeTimers();
  const input = screen.getByRole("textbox", { name: "Search" });
  fireEvent.change(input, { target: { value: "app" } });
  expect(input.getAttribute("value")).toBe("app");
  expect(router.state.location.search).toEqual({ q: "start", tab: "details" });
  await act(async () => {
    await rs.advanceTimersByTimeAsync(200);
  });
  expect(router.state.location.search).toEqual({ q: "app", tab: "details" });
  expect(router.state.location.hash).toBe("table");
});

test("enter and blur flush, clear publishes immediately, and history cancels a queued draft", async () => {
  const { router, history } = await setup();
  rs.useFakeTimers();
  const input = screen.getByRole("textbox", { name: "Search" });
  fireEvent.change(input, { target: { value: "app" } });
  await actSynchronous(act, () => {
    fireEvent.keyDown(input, { key: "Enter" });
  });
  expect(router.state.location.search.q).toBe("app");
  fireEvent.change(input, { target: { value: "blurred" } });
  await actSynchronous(act, () => {
    fireEvent.blur(input);
  });
  expect(router.state.location.search.q).toBe("blurred");
  await actSynchronous(act, () => {
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  });
  expect(router.state.location.search.q).toBeUndefined();
  fireEvent.change(input, { target: { value: "discard" } });
  await actSynchronous(act, () => {
    history.back();
  });
  expect(input.getAttribute("value")).toBe("before");
  await act(async () => {
    await rs.advanceTimersByTimeAsync(300);
  });
  expect(router.state.location.search.q).toBe("before");
  rs.useRealTimers();
  await actSynchronous(act, () => {
    history.forward();
  });
  await waitFor(() => {
    expect(input.getAttribute("value")).toBe("");
  });
});

test.each(["resolve", "reject"])(
  "%s: an older navigation completion cannot overwrite typing, and failures roll back only the current revision",
  async (outcome) => {
    const { router } = await setup();
    const gate = Promise.withResolvers<void>();
    const { navigate } = router;
    const navigation = rs
      .spyOn(router, "navigate")
      .mockImplementation(async (options) => {
        await navigate(options);
        await gate.promise;
      });
    const input = screen.getByRole("textbox", { name: "Search" });
    fireEvent.change(input, { target: { value: "older" } });
    await actSynchronous(act, () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });
    fireEvent.change(input, { target: { value: "newer" } });
    await actSynchronous(act, () => {
      if (outcome === "reject") {
        gate.reject(new Error("Older write failed"));
      } else {
        gate.resolve();
      }
    });
    expect(input.getAttribute("value")).toBe("newer");
    navigation.mockRejectedValue(new Error("History write failed"));
    await actSynchronous(act, () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });
    expect(input.getAttribute("value")).toBe("older");
    expect(handleNavigationError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "History write failed" }),
      { area: "url-table-search" }
    );
  }
);

test("disposal settles every setter promise, including superseded in-flight publications", async () => {
  const promises: Promise<void>[] = [];
  const { router, unmount } = await setup((promise) => {
    promises.push(promise);
  });
  const gate = Promise.withResolvers<void>();
  const { navigate } = router;
  rs.spyOn(router, "navigate").mockImplementation(async (options) => {
    await navigate(options);
    await gate.promise;
  });
  rs.useFakeTimers();
  const input = screen.getByRole("textbox", { name: "Search" });
  fireEvent.change(input, { target: { value: "first" } });
  await actSynchronous(act, () => {
    fireEvent.keyDown(input, { key: "Enter" });
  });
  fireEvent.change(input, { target: { value: "second" } });
  await actSynchronous(act, () => {
    fireEvent.keyDown(input, { key: "Enter" });
  });
  fireEvent.change(input, { target: { value: "queued" } });
  let settled = 0;
  function countSettlement() {
    settled += 1;
  }
  for (const promise of promises) {
    promise.then(countSettlement).catch((error: unknown) => {
      throw error;
    });
  }
  unmount();
  await act(async () => {
    await rs.advanceTimersByTimeAsync(0);
  });
  expect(settled).toBe(3);
  await act(async () => {
    await rs.advanceTimersByTimeAsync(300);
  });
  expect(router.state.location.search.q).toBe("second");
  gate.resolve();
  await Promise.all(promises);
});

test("synchronous history write failures use the navigation handler and settle the setter promise", async () => {
  const promises: Promise<void>[] = [];
  const { router } = await setup((promise) => {
    promises.push(promise);
  });
  rs.spyOn(router, "navigate").mockImplementation(() => {
    throw new Error("History quota exceeded");
  });
  const input = screen.getByRole("textbox", { name: "Search" });
  fireEvent.change(input, { target: { value: "draft" } });
  await actSynchronous(act, () => {
    fireEvent.keyDown(input, { key: "Enter" });
  });
  await Promise.all(promises);
  expect(input.getAttribute("value")).toBe("start");
  expect(handleNavigationError).toHaveBeenCalledWith(
    expect.objectContaining({ message: "History quota exceeded" }),
    { area: "url-table-search" }
  );
});

test("an idle flush cannot authorize an action after a newer draft supersedes it", async () => {
  const results: Promise<boolean>[] = [];
  await setup(undefined, (result) => {
    results.push(result);
  });
  await actSynchronous(act, () => {
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  });
  expect(await results[0]).toBe(true);
  await actSynchronous(act, () => {
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), {
      target: { value: "newer" },
    });
  });
  expect(await results[1]).toBe(false);
});

test("back navigation cancels a queued draft even after a same-query search write merged with a table metadata replace", async () => {
  const { router, history } = await setup();
  rs.useFakeTimers();
  const input = screen.getByRole("textbox", { name: "Search" });

  // Move the draft off "start" first so changing back to "start" emits a real onChange.
  fireEvent.change(input, { target: { value: "startx" } });
  await actSynchronous(act, () => {
    fireEvent.change(input, { target: { value: "start" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Sort" }));
  });
  expect(router.state.location.search.q).toBe("start");
  expect(router.state.location.search.sort).toBe("owner:desc");
  const mergedState: object = router.state.location.state;
  expect(
    "querylaneTableSearch" in mergedState &&
      typeof mergedState.querylaneTableSearch === "string"
  ).toBe(true);
  expect(
    "querylaneTableSort" in mergedState &&
      typeof mergedState.querylaneTableSort === "string"
  ).toBe(true);

  // Push a newer history entry, queue a draft, then navigate Back to the merged entry.
  await actSynchronous(act, () => {
    history.push("/instances/local/?q=next&tab=details#table");
  });
  expect(input.getAttribute("value")).toBe("next");

  fireEvent.change(input, { target: { value: "stale" } });
  await actSynchronous(act, () => {
    history.back();
  });
  expect(input.getAttribute("value")).toBe("start");
  await act(async () => {
    await rs.advanceTimersByTimeAsync(300);
  });
  expect(input.getAttribute("value")).toBe("start");
  expect(router.state.location.search.q).toBe("start");
});

test("router invalidation without navigation preserves a pending debounced search draft", async () => {
  const { router } = await setup();
  rs.useFakeTimers();
  const input = screen.getByRole("textbox", { name: "Search" });

  // Perform a prior history action so invalidation must not treat a stale action as fresh.
  await actSynchronous(act, () => {
    fireEvent.click(screen.getByRole("button", { name: "Sort" }));
  });
  expect(router.state.location.search.sort).toBe("owner:desc");

  fireEvent.change(input, { target: { value: "typed" } });
  await act(async () => {
    await router.invalidate();
  });
  expect(input.getAttribute("value")).toBe("typed");
  await act(async () => {
    await rs.advanceTimersByTimeAsync(300);
  });
  expect(input.getAttribute("value")).toBe("typed");
  expect(router.state.location.search.q).toBe("typed");
});

test("concurrent table sort publication preserves a pending debounced search draft", async () => {
  const { router } = await setup();
  rs.useFakeTimers();
  const input = screen.getByRole("textbox", { name: "Search" });

  fireEvent.change(input, { target: { value: "typing" } });
  await actSynchronous(act, () => {
    fireEvent.click(screen.getByRole("button", { name: "Sort" }));
  });
  expect(router.state.location.search.sort).toBe("owner:desc");
  expect(input.getAttribute("value")).toBe("typing");
  await act(async () => {
    await rs.advanceTimersByTimeAsync(300);
  });
  expect(input.getAttribute("value")).toBe("typing");
  expect(router.state.location.search.q).toBe("typing");
});
