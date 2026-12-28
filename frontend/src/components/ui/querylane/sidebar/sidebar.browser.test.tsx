import { page } from "@rstest/browser";
import { expect, test } from "@rstest/core";
import { screen } from "@testing-library/dom";
import { Profiler } from "react";
import { render } from "@/test/render-ui.test-utils";
import { useSidebar } from "./context";
import { SidebarTrigger } from "./controls";
import { SidebarProvider } from "./provider";
import { Sidebar } from "./sidebar";

const Navigation = () => {
  const { hoverRevealOpen } = useSidebar();

  return (
    <>
      <Sidebar
        collapsible="offcanvas"
        data-context-reveal={hoverRevealOpen ? "open" : "closed"}
        data-testid="navigation"
      />
      <SidebarTrigger aria-label="Pin navigation" />
    </>
  );
};

test("edge reveal, footer state and pinning stay in sync in every commit", async () => {
  const inconsistent = new Set<string>();

  const record = () => {
    const panel = screen.getByTestId("navigation");
    const { contextReveal = "", hoverReveal = "" } = panel.dataset;

    if (hoverReveal !== contextReveal) {
      inconsistent.add(`panel: ${hoverReveal}, context: ${contextReveal}`);
    }
  };

  await render(
    <Profiler id={crypto.randomUUID()} onRender={record}>
      <SidebarProvider defaultOpen={false}>
        <Navigation />
      </SidebarProvider>
    </Profiler>
  );

  const sidebar = page.getByTestId("navigation");
  const trigger = page.getByRole("button", { name: "Pin navigation" });

  await expect.element(sidebar).toHaveAttribute("aria-hidden", "true");

  await page.locator("body").hover({ position: { x: 8, y: 32 } });

  await expect.element(sidebar).toHaveAttribute("data-hover-reveal", "open");

  await trigger.press("Enter");

  await expect.element(sidebar).toHaveAttribute("data-hover-reveal", "closed");

  await expect.element(sidebar).not.toHaveAttribute("aria-hidden", "true");

  await trigger.press("Enter");

  await expect.element(sidebar).toHaveAttribute("aria-hidden", "true");

  expect([...inconsistent]).toEqual([]);
});
