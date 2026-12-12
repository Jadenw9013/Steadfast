import { expect, test, type Page } from "@playwright/test";

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("navigation fits phone, landscape and desktop and keeps Plan context", async ({ page }) => {
  for (const width of [320, 375, 390, 430, 639, 640, 641, 768, 844, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 640 && width < 1024 ? 390 : 844 });
    await page.goto("/?scene=shell&ai=1&route=/client/meal-plan");
    await expect(page.getByRole("heading", { name: "Synthetic mobile layout" })).toBeVisible();
    await noOverflow(page);
    const navigation = page.getByRole("navigation", { name: "Mobile navigation" });
    if (await navigation.isVisible()) {
      await expect(navigation.getByRole("link", { name: "Plan", exact: true })).toHaveAttribute(
        "aria-current",
        "page"
      );
      for (const link of await navigation.getByRole("link").all()) {
        const box = await link.boundingBox();
        expect(box!.height).toBeGreaterThanOrEqual(48);
        expect(box!.width).toBeGreaterThanOrEqual(48);
      }
    }
  }
});

test("fixed action is above navigation and receives the tap", async ({ page }) => {
  await page.goto("/?scene=shell&role=coach");
  const action = page.getByRole("button", { name: "Activate client (fixture)" });
  const nav = page.getByRole("navigation", { name: "Mobile navigation" });
  const box = (await action.boundingBox())!;
  const navBox = (await nav.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(navBox.y + 1);
  expect(
    await action.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })
  ).toBe(true);
});

test("send confirmation replaces optimistic bubble and failed unsend stays visible", async ({
  page,
}) => {
  let rows: object[] = [];
  let sends = 0;
  await page.route("**/api/messages?*", (route) => route.fulfill({ json: { messages: rows } }));
  await page.route("**/__test/send", async (route) => {
    sends++;
    const input = route.request().postDataJSON();
    rows = [
      {
        id: "confirmed-1",
        body: input.body,
        sender: {
          id: "synthetic-user",
          firstName: "Synthetic",
          lastName: "Client",
          activeRole: "CLIENT",
        },
        createdAt: new Date().toISOString(),
      },
    ];
    await route.fulfill({ json: { messageId: "confirmed-1" } });
  });
  await page.route("**/api/messages/confirmed-1", (route) =>
    route.fulfill({ status: 500, json: { error: "Synthetic refusal" } })
  );
  await page.goto("/?scene=messages");
  await page.getByRole("textbox", { name: "Type a message" }).fill("Synthetic sent message");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Synthetic sent message", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Unsend message" })).toBeVisible();
  await page.getByRole("button", { name: "Unsend message" }).click();
  await expect(page.getByRole("alert")).toContainText("Removal could not be confirmed");
  await expect(page.getByText("Synthetic sent message", { exact: true })).toBeVisible();
  expect(sends).toBe(1);
  await noOverflow(page);
});

test("failed send never overwrites a newer composer draft", async ({ page }) => {
  let reject: (() => void) | undefined;
  await page.route("**/api/messages?*", (route) => route.fulfill({ json: { messages: [] } }));
  await page.route("**/__test/send", async (route) => {
    await new Promise<void>((resolve) => {
      reject = resolve;
    });
    await route.fulfill({ status: 503, json: { error: "Synthetic offline" } });
  });
  await page.goto("/?scene=messages");
  const composer = page.getByRole("textbox", { name: "Type a message" });
  await composer.fill("First outgoing draft");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect.poll(() => Boolean(reject)).toBe(true);
  await composer.fill("Newer unsent draft");
  reject!();
  await expect(page.getByRole("alert")).toContainText("newer draft has been kept");
  await expect(composer).toHaveValue("Newer unsent draft");
  await expect(page.getByText("First outgoing draft", { exact: true })).toBeVisible();
});

test("message composer fits above navigation on short and tall phone screens", async ({ page }) => {
  await page.route("**/api/messages?*", (route) => route.fulfill({ json: { messages: [] } }));
  for (const height of [500, 844]) {
    await page.setViewportSize({ width: 390, height });
    await page.goto("/?scene=messages&route=/client/messages");
    const send = page.getByRole("button", { name: "Send message" });
    const nav = page.getByRole("navigation", { name: "Mobile navigation" });
    const sendBox = (await send.boundingBox())!;
    const navBox = (await nav.boundingBox())!;
    expect(sendBox.y).toBeGreaterThan(64);
    expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(navBox.y + 1);
    await noOverflow(page);
  }
});

test("autosave captures the latest character and serializes in-flight edits", async ({ page }) => {
  const writes: Array<{ answers: { sections: Array<{ answers: Array<{ value: string }> }> } }> = [];
  let release: (() => void) | undefined;
  await page.route("**/__test/intake", async (route) => {
    writes.push(route.request().postDataJSON());
    if (writes.length === 1)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    await route.fulfill({
      json: {
        success: true,
        submissionId: "synthetic-submission",
        revision: String(writes.length).repeat(64),
      },
    });
  });
  await page.goto("/?scene=intake");
  const field = page.getByRole("textbox").first();
  await field.fill("A");
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].answers.sections[0].answers[0].value).toBe("A");
  await field.fill("AB");
  release!();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1].answers.sections[0].answers[0].value).toBe("AB");
  await expect(page.getByText(/Saved/, { exact: false }).first()).toBeVisible();
  await noOverflow(page);
});

test("shopping has large touch rows and preserves checks while switching days", async ({
  page,
}) => {
  await page.goto("/?scene=shopping");
  const check = page.getByRole("checkbox").first();
  await check.check();
  await page.getByLabel("Shop for").selectOption("1");
  await expect(check).not.toBeChecked();
  await page.getByLabel("Shop for").selectOption("0");
  await expect(check).toBeChecked();
  const box = await check.evaluate((el) => el.closest("label")!.getBoundingClientRect().toJSON());
  expect(box.height).toBeGreaterThanOrEqual(48);
  await noOverflow(page);
});

test("reduced motion disables smooth scrolling and decorative movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?scene=shell");
  const styles = await page.evaluate(() => ({
    scrolling: getComputedStyle(document.documentElement).scrollBehavior,
    duration: getComputedStyle(document.querySelector("button")!).transitionDuration,
  }));
  expect(styles.scrolling).toBe("auto");
  expect(styles.duration.split(",").every((n) => parseFloat(n) <= 0.001)).toBe(true);
});

test("dialog contains focus, scrolls on a short screen, and restores the trigger", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await page.goto("/?scene=dialog");
  const trigger = page.getByRole("button", { name: "Open details" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Plan details" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  expect(await dialog.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await noOverflow(page);
});

test("failed intake save retains answers and succeeds on explicit retry", async ({ page }) => {
  let calls = 0;
  await page.route("**/__test/intake", (route) => {
    calls++;
    return calls === 1
      ? route.fulfill({ status: 503, json: { error: "Synthetic offline" } })
      : route.fulfill({
          json: { success: true, revision: "1".repeat(64), submissionId: "synthetic" },
        });
  });
  await page.goto("/?scene=intake");
  await page.getByRole("textbox").first().fill("Keep this answer");
  await expect(page.getByRole("button", { name: "Retry save" })).toBeVisible();
  await expect(page.getByRole("textbox").first()).toHaveValue("Keep this answer");
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  expect(calls).toBe(2);
  await expect(page.getByRole("button", { name: "Retry save" })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
