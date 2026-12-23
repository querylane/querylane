import { openAdminShell } from "../visual/console/console-resource.fixture";
import { expect, test } from "./browser.test-utils";

test.use({ hasTouch: true });

test("mobile navigation dismisses by swiping and restores keyboard focus", async ({
  page,
  context,
  checkAccessibility,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await openAdminShell(page);

  const trigger = page.getByRole("button", { name: "Open navigation menu" });

  await trigger.click();

  const drawer = page.getByRole("dialog", { name: "Sidebar" });

  await expect(drawer).toBeVisible();

  const bounds = await drawer.boundingBox();

  if (!bounds) {
    throw new Error("Expected mobile navigation drawer bounds");
  }

  await checkAccessibility();

  await test.step("swipe the navigation header closed", async () => {
    await page.mouse.move(bounds.x + bounds.width - 30, bounds.y + 4);

    await page.mouse.down();

    await page.mouse.move(bounds.x + 10, bounds.y + 4, { steps: 8 });

    await page.mouse.up();

    await expect(drawer).toBeHidden();
  });

  await test.step("reopen and dismiss from the keyboard", async () => {
    await trigger.click();

    await expect(drawer).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(drawer).toBeHidden();

    await expect(trigger).toBeFocused();
  });

  await test.step("dismiss with a touch swipe followed by a stationary sample", async () => {
    await trigger.click();

    await expect(drawer).toBeVisible();

    const session = await context.newCDPSession(page);

    const timestamp = Date.now() / 1000;

    try {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: 258, y: 4 }],
        timestamp,
      });

      const positions = [230, 180, 130, 80, 20, 20];

      const move = async (index: number): Promise<void> => {
        const x = positions.at(index);

        if (x === undefined) {
          return;
        }

        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: 4 }],
          timestamp: timestamp + (index + 1) / 120,
        });

        await move(index + 1);
      };

      await move(0);

      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
        timestamp: timestamp + (positions.length + 1) / 120,
      });

      await expect(drawer).toBeHidden();
    } finally {
      await session.detach();
    }
  });
});
