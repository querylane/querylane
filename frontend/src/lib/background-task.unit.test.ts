import { expect, test } from "@rstest/core";
import { observeTask } from "@/lib/background-task";

test("background work reports rejection once and completes after reporting", async () => {
  const errors: unknown[] = [];

  const task = Promise.withResolvers<string>();

  const observation = observeTask(task.promise, (reason) => {
    errors.push(reason);
  });

  expect(errors).toEqual([]);

  const failure = new Error("Failed");

  task.reject(failure);

  await observation.finished;

  expect(errors).toEqual([failure]);
});

test("successful and absent tasks do not report errors", async () => {
  const errors: unknown[] = [];

  const report = (error: unknown) => {
    errors.push(error);
  };

  await observeTask(Promise.resolve("done"), report).finished;

  await observeTask(undefined, report).finished;

  expect(errors).toEqual([]);
});
