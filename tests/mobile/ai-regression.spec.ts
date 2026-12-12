import { expect, test, type Page } from "@playwright/test";

type Workspace = {
  contextRevision: number;
  profileRevision: number;
  runs: Array<{
    status: string;
    createdAt: string;
    attempts: number;
    lastError: string | null;
    nextAttemptAt: string | null;
  }>;
  [key: string]: unknown;
};
async function fixtureWorkspace(page: Page): Promise<Workspace> {
  return page.evaluate(() =>
    JSON.parse(
      JSON.stringify((window as unknown as { __mobileAiWorkspace: Workspace }).__mobileAiWorkspace)
    )
  );
}
async function interceptWorkspace(page: Page) {
  await page.route("**/api/client/ai-coach/workspace", async (route) =>
    route.fulfill({ json: { data: await fixtureWorkspace(page) } })
  );
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("AI preparation is truthful for retry, failure, delayed and completed states at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await interceptWorkspace(page);
  for (const [status, age, title] of [
    ["RETRY_WAIT", 30, "Waiting to retry"],
    ["FAILED", 30, "Preparation did not finish"],
    ["RUNNING", 600, "Taking longer than expected"],
    ["COMPLETED", 30, "Preparation finished"],
  ] as const) {
    const createdAt = new Date(Date.now() - age * 1000).toISOString();
    await page.goto(
      `/?scene=ai&ai=1&aiScreen=progress&aiState=${status}&aiCreatedAt=${encodeURIComponent(createdAt)}&route=/client/ai-coach/progress`
    );
    const card = page.getByRole("region", { name: "Plan preparation status" });
    await expect(card.getByText(title, { exact: true })).toBeVisible();
    await expect(page.getByText(/ready shortly|95%|Metabolic Profiling/)).toHaveCount(0);
    if (status === "RETRY_WAIT") {
      await expect(card).toContainText("Attempts used: 2 of 3");
      await expect(card).toContainText("Eligible to retry after");
      await expect(card.locator('[class*="animate-"]')).toHaveCount(0);
    }
    if (status === "FAILED")
      await expect(page.getByRole("button", { name: "Retry preparation" })).toBeVisible();
    if (status === "RUNNING") {
      await expect(card).toContainText("Requested 10 minutes ago");
      await page.reload();
      await expect(page.getByText(title, { exact: true })).toBeVisible();
      expect((await fixtureWorkspace(page)).runs[0].createdAt).toBe(createdAt);
      // The identical server timestamp survives remount, rather than resetting age to zero.
      await expect(page.getByRole("region", { name: "Plan preparation status" })).toContainText(
        "Requested 10 minutes ago"
      );
    }
    if (status === "COMPLETED") await expect(card.locator('[class*="animate-"]')).toHaveCount(0);
    await noOverflow(page);
  }
});

test("AI workspace failure recovers on reconnect and removes its stale warning", async ({
  page,
}) => {
  let connected = false;
  await page.route("**/api/client/ai-coach/workspace", async (route) => {
    if (!connected)
      return route.fulfill({ status: 503, json: { error: { message: "Synthetic offline" } } });
    return route.fulfill({ json: { data: await fixtureWorkspace(page) } });
  });
  await page.goto("/?scene=ai&ai=1&aiScreen=progress&aiState=COMPLETED");
  await expect(
    page.getByText("Unable to refresh your coaching status. Please try again.")
  ).toBeVisible();
  connected = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(
    page.getByText("Unable to refresh your coaching status. Please try again.")
  ).toHaveCount(0);
  await expect(page.getByText("Preparation finished", { exact: true })).toBeVisible();
});

test("AI mutation invalidates an older workspace read before accepting newer state", async ({
  page,
}) => {
  let releaseOld: (() => void) | undefined;
  let startedOld = false;
  let mutationConfirmed = false;
  let readCount = 0;
  await page.route("**/api/client/ai-coach/workspace", async (route) => {
    readCount++;
    const old = await fixtureWorkspace(page);
    if (readCount === 1) {
      startedOld = true;
      await new Promise<void>((resolve) => {
        releaseOld = resolve;
      });
      // The browser is expected to abort this read during the mutation.
      await route.fulfill({ json: { data: old } }).catch(() => undefined);
      return;
    }
    const current = {
      ...old,
      profileRevision: 2,
      runs: old.runs.map((run) => ({ ...run, status: "COMPLETED" })),
    };
    await route.fulfill({ json: { data: current } });
  });
  await page.route("**/api/client/ai-coach/runs/synthetic-mobile-run/retry", async (route) => {
    mutationConfirmed = true;
    await route.fulfill({ json: { data: {} } });
  });
  await page.goto("/?scene=ai&ai=1&aiScreen=progress&aiState=FAILED");
  await expect.poll(() => startedOld).toBe(true);
  await page.getByRole("button", { name: "Retry preparation" }).click();
  await expect.poll(() => mutationConfirmed).toBe(true);
  await expect(page.getByText("Preparation finished", { exact: true })).toBeVisible();
  releaseOld!();
  await expect(page.getByText("Preparation did not finish", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Preparation finished", { exact: true })).toBeVisible();
});

test("AI intake keeps edits after failed save and focuses the next step after retry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await interceptWorkspace(page);
  const writes: Array<{ answers: { experienceLevel: string } }> = [];
  await page.route("**/api/client/ai-coach/commands", async (route) => {
    writes.push(route.request().postDataJSON());
    if (writes.length === 1)
      return route.fulfill({
        status: 503,
        json: { error: { message: "Synthetic save did not finish. Your choices remain here." } },
      });
    return route.fulfill({ json: { data: {} } });
  });
  await page.goto("/?scene=ai&ai=1&aiScreen=intake&route=/client/ai-coach/intake");
  await page.getByRole("button", { name: /General Fitness/ }).click();
  await page.getByRole("button", { name: /Beginner/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Synthetic save did not finish" }).last()
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Beginner/ })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByRole("button", { name: /Intermediate/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Set up your training week" })).toBeFocused();
  expect(writes).toHaveLength(2);
  expect(writes[0].answers.experienceLevel).toBe("NEW");
  expect(writes[1].answers.experienceLevel).toBe("RETURNING");
  await noOverflow(page);
});
