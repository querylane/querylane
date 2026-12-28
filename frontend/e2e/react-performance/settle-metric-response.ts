import type { Response } from "playwright/test";

export async function settleMetricResponses(
  responses: readonly [Pick<Response, "finished">, Pick<Response, "finished">],
  confirmRendered: () => Promise<void>
): Promise<void> {
  await Promise.all(
    responses.map(async (response) => {
      const error = await response.finished();
      if (error) {
        throw error;
      }
    })
  );
  await confirmRendered();
}
