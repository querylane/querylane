import { expect, test } from "@rstest/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { actSynchronous } from "@/test/async-act";

const agent = createAgent({ allow: () => true });

async function agentSetChecked(ref: string, checked: boolean) {
  // Let React commit controlled changes before the SDK verifies the result.
  let result: ReturnType<typeof agent.act> | undefined;
  await actSynchronous(act, () => {
    result = agent.act({
      steps: [{ ref, action: "setChecked", args: [checked] }],
    });
  });
  return await result;
}

test("the native checkbox distinguishes programmatic clicks from agent changes", async () => {
  const sources: string[] = [];
  render(
    <Checkbox
      aria-label="Show column"
      onCheckedChange={(_checked, details) => {
        sources.push(details.source);
      }}
    />
  );
  const checkbox = screen.getByRole("checkbox", { name: "Show column" });
  fireEvent.click(checkbox);
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
  expect(await agent.query({ text: "Show column" })).toEqual([
    expect.objectContaining({
      component: "checkbox",
      checked: true,
      actions: ["setChecked"],
    }),
  ]);
  await expect(agentSetChecked("Show column", false)).resolves.toMatchObject({
    ok: true,
  });
  expect(checkbox.getAttribute("aria-checked")).toBe("false");
  expect(sources).toEqual(["programmatic", "agent"]);
});

function MixedCheckbox() {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox
      aria-label="Partial selection"
      checked={checked}
      indeterminate={!checked}
      onCheckedChange={setChecked}
    />
  );
}

test("a mixed checkbox is not mistaken for false or toggled to the opposite requested state", async () => {
  render(<MixedCheckbox />);
  const checkbox = screen.getByRole("checkbox", { name: "Partial selection" });
  await expect(
    agentSetChecked("Partial selection", false)
  ).resolves.toMatchObject({
    ok: false,
  });
  expect(checkbox.getAttribute("aria-checked")).toBe("mixed");
  await expect(
    agentSetChecked("Partial selection", true)
  ).resolves.toMatchObject({
    ok: true,
  });
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
});

test("an agent cannot hide the last visible column", async () => {
  render(<Checkbox aria-label="Only column" checked={true} disabled={true} />);
  await expect(agentSetChecked("Only column", false)).resolves.toMatchObject({
    ok: false,
  });
  const checkbox = screen.getByRole("checkbox", { name: "Only column" });
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
});
