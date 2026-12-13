import { page } from "@rstest/browser";
import { expect, test } from "@rstest/core";
import { screen } from "@testing-library/dom";
import { render } from "@/__tests__/render-ui";
import { OverflowTooltip } from "@/components/ui/overflow-tooltip";

const MAX_IDENTIFIER_BYTES = 63;

test("wraps a full PostgreSQL identifier when truncated text is hovered", async () => {
  const value = "W".repeat(MAX_IDENTIFIER_BYTES);
  await render(
    <div className="w-24">
      <OverflowTooltip className="block truncate">{value}</OverflowTooltip>
    </div>
  );

  const trigger = page
    .locator('[data-querylane-slot="tooltip-trigger"]')
    .filter({ hasText: value });
  await expect.element(trigger).toBeVisible();
  await trigger.hover();
  await expect.element(page.getByRole("tooltip")).toBeVisible();
  await expect
    .element(page.getByRole("tooltip").getByText(value))
    .toBeVisible();
  const tooltip = screen.getByRole("tooltip");
  expect(tooltip.scrollWidth).toBeLessThanOrEqual(tooltip.clientWidth);
});
