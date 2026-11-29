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
  // Unanswered: the link points at the picker, so copying it or opening it
  // in a new tab never yields a wave-less share link.
  await expect(shareLink).toHaveAttribute("href", "#share-wave-select");
  await shareLink.click();

  await expect(page).toHaveURL(/\/en\/races\/valencia-marathon\/2026\/$/);
  const alert = page.locator("[data-wave-picker]").getByRole("alert");
  await expect(alert).toHaveText(
    "Choose your start wave, or say you don’t know it yet.",
  );
  // The blocked click moves focus to the picker, which describes the error.
  await expect(waveSelect).toBeFocused();
  await expect(waveSelect).toHaveAttribute(
    "aria-describedby",
    /\bshare-wave-error\b/,
  );
  await expect(page.locator("#share-wave-error")).toHaveText(
    "Choose your start wave, or say you don’t know it yet.",
  );

  // A repeated blocked click re-creates the alert so it is announced again.
  await alert.evaluate((element) => {
    element.setAttribute("data-first-alert", "");
  });
  await shareLink.click();
  await expect(alert).toHaveCount(1);
  await expect(alert).not.toHaveAttribute("data-first-alert", "");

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
  await expect(notice).toContainText("No se ha elegido salida");
  await expect(notice).toContainText(
    "Estas horas se calculan desde la salida general, a las 08:15 (Europe/Madrid). Algunas salidas son hasta 80 min más tarde",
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

test("middle-clicking the link before choosing a wave opens nothing", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, "No middle mouse button on touch devices");
  await page.goto(VALENCIA_EN);
  await waitForPlannerHydration(page);

  const shareLink = page.getByRole("link", { name: /Generate share link/i });
  await shareLink.click({ button: "middle" });

  await expect(
    page.locator("[data-wave-picker]").getByRole("alert"),
  ).toBeVisible();
  // Give a would-be new tab a moment to appear.
  await page.waitForTimeout(300);
  expect(context.pages()).toHaveLength(1);
});

test("Enter in a text field shows the localised wave error, not the browser's", async ({
  page,
}) => {
  await page.goto("/es/races/valencia-marathon/2026/");
  const waveSelect = page.getByLabel(/Salida \(obligatoria\)/i);
  await expect
    .poll(() =>
      waveSelect.evaluate(
        (element) => !element.closest("astro-island")?.hasAttribute("ssr"),
      ),
    )
    .toBe(true);

  await expect(waveSelect).not.toHaveAttribute("required", "");
  await expect(waveSelect).toHaveAttribute("aria-required", "true");

  const nickname = page.getByLabel(/apodo/i);
  await nickname.fill("Maria");
  await nickname.press("Enter");

  await expect(page).toHaveURL(/\/es\/races\/valencia-marathon\/2026\/$/);
  await expect(
    page.locator("[data-wave-picker]").getByRole("alert"),
  ).toHaveText("Elige tu salida o indica que aún no la sabes.");
  await expect(waveSelect).toBeFocused();

  await waveSelect.selectOption("2");
  await nickname.press("Enter");
  await expect(page).toHaveURL(
    /\/es\/share\/valencia-marathon\/2026\/#.*wave=2/,
  );
  await expect(page.locator('[data-start-basis="wave"]')).toContainText(
    "Horas calculadas para la salida «Oleada 3",
  );
});

test("going back to the planner keeps the link in step with the picker", async ({
  page,
}) => {
  await page.goto(VALENCIA_EN);
  const waveSelect = await waitForPlannerHydration(page);
  await expect(waveSelect).toHaveAttribute("autocomplete", "off");

  await waveSelect.selectOption("4");
  await page.getByRole("link", { name: /Generate share link/i }).click();
  await expect(page).toHaveURL(/\/en\/share\/valencia-marathon\/2026\/#/);

  await page.goBack();
  const restored = await waitForPlannerHydration(page);
  const shareLink = page.getByRole("link", { name: /Generate share link/i });
  const selected = await restored.inputValue();
  if (selected === "4") {
    await expect(shareLink).toHaveAttribute("href", /wave=4/);
  } else {
    expect(selected).toBe("");
    await expect(shareLink).toHaveAttribute("href", "#share-wave-select");
  }
});
