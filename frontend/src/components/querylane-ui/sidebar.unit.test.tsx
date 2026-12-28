import { describe, expect, rs, test } from "@rstest/core";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profiler } from "react";
import {
  Sidebar,
  SidebarInset,
  SidebarMenuButton,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/querylane-ui/sidebar";
import { useSidebar } from "@/components/querylane-ui/sidebar-context";
import { Button } from "@/components/ui/button";

function stubDesktopHoverViewport(canHover = true) {
  Object.defineProperty(globalThis.window, "innerWidth", {
    configurable: true,
    value: 1280,
  });
  rs.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: rs.fn(),
    dispatchEvent: rs.fn(),
    matches: canHover && query === "(hover: hover) and (pointer: fine)",
    media: query,
    onchange: null,
    removeEventListener: rs.fn(),
  }));
}

function dispatchPointerMove(
  clientX: number,
  options: { clientY?: number; pointerType?: string } = {}
) {
  const event = new Event("pointermove");
  Object.defineProperties(event, {
    clientX: { value: clientX },
    clientY: { value: options.clientY ?? 100 },
    pointerType: { value: options.pointerType ?? "mouse" },
  });
  globalThis.window.dispatchEvent(event);
}

function stubSidebarBounds(sidebarPanel: HTMLElement) {
  const geometry = {
    bottom: 776,
    height: 720,
    left: 0,
    right: 256,
    top: 56,
    width: 256,
    x: 0,
    y: 56,
  };
  const domRectSerializer = "toJSON" satisfies keyof DOMRect;
  const bounds: DOMRect = {
    ...geometry,
    [domRectSerializer]() {
      return geometry;
    },
  };
  rs.spyOn(sidebarPanel, "getBoundingClientRect").mockReturnValue(bounds);
}

function renderCollapsedOffcanvasSidebar() {
  render(
    <SidebarProvider defaultOpen={false}>
      <Sidebar collapsible="offcanvas" data-testid="sidebar-panel">
        <SidebarMenuButton>Hidden navigation</SidebarMenuButton>
      </Sidebar>
      <SidebarInset>
        <Button type="button">Main action</Button>
        <SidebarTrigger aria-label="Toggle navigation" />
      </SidebarInset>
    </SidebarProvider>
  );

  const sidebarPanel = screen.getByTestId("sidebar-panel");
  stubSidebarBounds(sidebarPanel);
  return sidebarPanel;
}

function ObservedSidebar() {
  // AppSidebar reads this flag to choose its expanded or collapsed footer.
  const { hoverRevealOpen } = useSidebar();
  return (
    <Sidebar
      collapsible="offcanvas"
      data-context-reveal={hoverRevealOpen ? "open" : "closed"}
      data-testid="sidebar-panel"
    />
  );
}

describe("sidebar hover reveal", () => {
  test("commits the panel and its context consumers together", () => {
    stubDesktopHoverViewport();
    const profilerId = crypto.randomUUID();
    const commits: string[][] = [];
    function recordReveal() {
      const panel = screen.getByTestId("sidebar-panel");
      commits.push([
        panel.getAttribute("data-hover-reveal") ?? "",
        panel.getAttribute("data-context-reveal") ?? "",
      ]);
    }
    render(
      <Profiler id={profilerId} onRender={recordReveal}>
        <SidebarProvider defaultOpen={false}>
          <ObservedSidebar />
        </SidebarProvider>
      </Profiler>
    );
    commits.length = 0;
    act(() => {
      dispatchPointerMove(8);
    });
    act(() => {
      globalThis.window.dispatchEvent(new Event("blur"));
    });
    expect(commits).toEqual([
      ["open", "open"],
      ["closed", "closed"],
    ]);
  });

  test("retracts the temporary reveal after the pointer leaves the sidebar", async () => {
    stubDesktopHoverViewport();
    const sidebarPanel = renderCollapsedOffcanvasSidebar();

    act(() => {
      dispatchPointerMove(8);
    });
    await waitFor(() => {
      expect(sidebarPanel.getAttribute("data-hover-reveal")).toBe("open");
    });

    act(() => {
      dispatchPointerMove(400);
    });

    await waitFor(() => {
      expect(sidebarPanel.getAttribute("data-hover-reveal")).toBe("closed");
    });
  });

  test("retracts the temporary reveal after the pointer leaves vertically", async () => {
    stubDesktopHoverViewport();
    const sidebarPanel = renderCollapsedOffcanvasSidebar();

    act(() => {
      dispatchPointerMove(8, { clientY: 100 });
    });
    await waitFor(() => {
      expect(sidebarPanel.getAttribute("data-hover-reveal")).toBe("open");
    });

    act(() => {
      dispatchPointerMove(50, { clientY: 20 });
    });

    await waitFor(() => {
      expect(sidebarPanel.getAttribute("data-hover-reveal")).toBe("closed");
    });
  });

  test("pinning and collapsing the sidebar clears the temporary reveal", async () => {
    stubDesktopHoverViewport();
    const sidebarPanel = renderCollapsedOffcanvasSidebar();
    act(() => {
      dispatchPointerMove(8);
    });
    expect(sidebarPanel.getAttribute("data-hover-reveal")).toBe("open");

    await userEvent.click(screen.getByRole("button", { name: "Expand menu" }));

    await waitFor(() => {
      expect(sidebarPanel.parentElement?.getAttribute("data-state")).toBe(
        "expanded"
      );
    });
    expect(
      screen.getByRole("button", { name: "Hidden navigation" }).tabIndex
    ).toBe(0);
    await userEvent.click(
      screen.getByRole("button", { name: "Toggle navigation" })
    );
    await waitFor(() => {
      expect(sidebarPanel.parentElement?.getAttribute("data-state")).toBe(
        "collapsed"
      );
    });
    expect(sidebarPanel.getAttribute("data-hover-reveal")).toBe("closed");
    expect(sidebarPanel.getAttribute("aria-hidden")).toBe("true");
  });
});
