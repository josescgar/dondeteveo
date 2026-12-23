import { expect, test } from "@playwright/test";

test("course line on the race page follows the planner", async ({ page }) => {
  await page.goto("/en/races/valencia-marathon/2026/");

  const line = page.locator("[data-course-line]");
  const basis = page.locator("[data-course-line-basis]");
  await line.scrollIntoViewIfNeeded();
  await expect(basis).toContainText("05:00/km, starting at 08:15");
  await expect(line.locator("li").last()).toContainText("11:45");

  const pace = page.getByLabel(/Pace per km/i);
  await expect
    .poll(() =>
      pace.evaluate(
        (element) => !element.closest("astro-island")?.hasAttribute("ssr"),
      ),
    )
    .toBe(true);
  await pace.fill("06:00");
  await expect(basis).toContainText("06:00/km");
  await expect(line.locator("li").last()).toContainText("12:28");

  // A half-typed value keeps the last valid plan.
  await pace.fill("07");
  await expect(basis).toContainText("06:00/km");

  await page.getByLabel(/Start wave/i).selectOption({ index: 2 });
  await expect(basis).toContainText("starting at 08:25");
});

test("home line can be paused and links to its race", async ({ page }) => {
  await page.goto("/en/");
  const hero = page.locator("[data-hero-line]");
  await expect(hero.getByRole("link")).toHaveAttribute(
    "href",
    /^\/en\/races\/[\w-]+\/\d{4}\/$/,
  );

  await hero.getByRole("button", { name: "Pause the animation" }).click();
  await expect(
    hero.getByRole("button", { name: "Play the animation" }),
  ).toBeVisible();
  // The frame already in flight may still land; after it, nothing moves.
  await page.waitForTimeout(100);
  const runner = hero.locator(".hero-line-runner");
  const position = await runner.getAttribute("cx");
  await page.waitForTimeout(300);
  expect(await runner.getAttribute("cx")).toBe(position);
});

test("share page unrolls the course into the line of stops", async ({
  page,
}) => {
  await page.goto(
    "/en/share/valencia-marathon/2026/#mode=pace&value=05%3A00&name=Marta&wave=5",
  );
  await expect(page.locator('.course-line[data-phase="line"]')).toBeVisible();
  await expect(page.locator(".course-line-drawing")).toHaveCount(0);
  await expect(page.locator("[data-predicted-point-card]")).toHaveCount(17);
  await expect(page.locator("[data-share-race-date]")).toHaveText(/2026/);
});

test("reduced motion shows the stops at once and keeps the home line still", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(
    "/en/share/valencia-marathon/2026/#mode=pace&value=05%3A00&wave=5",
  );
  await expect(
    page.locator("[data-predicted-point-card]").first(),
  ).toBeVisible();
  await expect(page.locator(".course-line-drawing")).toHaveCount(0);

  await page.goto("/en/");
  await expect(
    page.getByRole("button", { name: "Play the animation" }),
  ).toBeVisible();
});
