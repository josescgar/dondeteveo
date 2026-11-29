import { expect, test, type Page } from "@playwright/test";

// Valencia 2026 has 9 waves from 08:15 (general start) to 09:35, so a runner
// who skips the wave picker would share times up to 80 min early. Runs in both
// the desktop and mobile Playwright projects.
const VALENCIA_EN = "/en/races/valencia-marathon/2026/";
const VALENCIA_SHARE_ES = "/es/share/valencia-marathon/2026/";

const waitForPlannerHydration = async (page: Page) => {
  const waveSelect = page.getByLabel(/Start wave \(required\)/i);
  await expect
    .poll(() =>
      waveSelect.evaluate(
        (element) => !element.closest("astro-island")?.hasAttribute("ssr"),
      ),
    )
    .toBe(true);
  return waveSelect;
};

test("planner blocks the share link until a wave is chosen", async ({
  page,
}) => {
  await page.goto(VALENCIA_EN);
  const waveSelect = await waitForPlannerHydration(page);

  await expect(page.locator("[data-wave-picker]")).toContainText(
    "some start up to 80 min after the general start",
  );

  const shareLink = page.getByRole("link", { name: /Generate share link/i });
  await shareLink.click();

  await expect(page).toHaveURL(/\/en\/races\/valencia-marathon\/2026\/$/);
  await expect(
    page.locator("[data-wave-picker]").getByRole("alert"),
  ).toHaveText("Choose your start wave, or say you don’t know it yet.");

  await waveSelect.selectOption({ label: "Wave 5 (3:20-3:31) · 08:55" });
  await expect(
    page.locator("[data-wave-picker]").getByRole("alert"),
  ).toHaveCount(0);
  await expect(shareLink).toHaveAttribute("href", /wave=4/);

  await shareLink.click();
  await expect(page).toHaveURL(/\/en\/share\/valencia-marathon\/2026\/#/);
  await expect(page.locator('[data-start-basis="wave"]')).toHaveText(
    "Times calculated for Wave 5 (3:20-3:31), starting at 08:55 (Europe/Madrid).",
  );
  await expect(
    page.locator('[data-start-basis="general-fallback"]'),
  ).toHaveCount(0);
});

test("planner lets a runner share without a wave after a clear warning", async ({
  page,
}) => {
  await page.goto(VALENCIA_EN);
  const waveSelect = await waitForPlannerHydration(page);

  await waveSelect.selectOption("unknown");
  await expect(page.locator("[data-wave-fallback-warning]")).toHaveText(
    "Times will be counted from the general start at 08:15 (Europe/Madrid). Some waves start up to 80 min later, so your supporters could arrive too early.",
  );

  const shareLink = page.getByRole("link", { name: /Generate share link/i });
  await expect(shareLink).not.toHaveAttribute("href", /wave=/);

  await shareLink.click();
  await expect(page).toHaveURL(/\/en\/share\/valencia-marathon\/2026\/#/);
  const notice = page.locator('[data-start-basis="general-fallback"]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("No start wave chosen");
  await expect(notice).toContainText(
    "These times are counted from the general start at 08:15 (Europe/Madrid).",
  );
});

test("an old share link without a wave keeps working and warns the spectator", async ({
  page,
}) => {
  await page.goto(`${VALENCIA_SHARE_ES}#mode=pace&value=05%3A00`);

  const cards = page.locator("[data-predicted-point-card]");
  await expect(cards.first()).toBeVisible();

  const notice = page.locator('[data-start-basis="general-fallback"]');
  await expect(notice).toContainText("No se ha elegido cajón de salida");
  await expect(notice).toContainText(
    "Estas horas se calculan desde la salida general, a las 08:15 (Europe/Madrid). Algunos cajones salen hasta 80 min más tarde",
  );
});

test("share view without waves shows no start-wave notice", async ({
  page,
}) => {
  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00",
  );

  await expect(
    page.locator("[data-predicted-point-card]").first(),
  ).toBeVisible();
  await expect(page.locator("[data-start-basis]")).toHaveCount(0);
});
