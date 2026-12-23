import { expect, test } from "@playwright/test";

import { buildRacePath } from "../../src/lib/routes";
import { getAllRaceEditions } from "../../src/lib/races/catalog";

const expectNoHorizontalOverflow = async (
  page: import("@playwright/test").Page,
) => {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );

  expect(hasOverflow).toBe(false);
};

const clickRouteLineCenter = async (
  page: import("@playwright/test").Page,
  selector: string,
) => {
  const routeLine = page.locator(selector);

  await expect(routeLine).toHaveCount(1);

  await routeLine.evaluate((element) => {
    const path = element as SVGPathElement;
    const matrix = path.getScreenCTM();

    if (!matrix) {
      return;
    }

    const midpoint = path.getPointAtLength(path.getTotalLength() / 2);
    const screenPoint = new DOMPoint(midpoint.x, midpoint.y).matrixTransform(
      matrix,
    );
    path.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        clientX: screenPoint.x,
        clientY: screenPoint.y,
        screenX: screenPoint.x,
        screenY: screenPoint.y,
        view: window,
      }),
    );
  });
};

const getFieldBoxes = async (page: import("@playwright/test").Page) =>
  page.locator("[data-race-info-field]").evaluateAll((elements) =>
    elements.map((element) => {
      const { top, left, width, height } = element.getBoundingClientRect();

      return { top, left, width, height };
    }),
  );

const getMetaContent = async (
  page: import("@playwright/test").Page,
  selector: string,
) => page.locator(selector).getAttribute("content");

test("root redirects to the canonical Spanish homepage", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/es\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("race discovery reaches a race page and share flow", async ({ page }) => {
  await page.goto("/en/races/");
  await expect(page.getByLabel("Country").locator("option")).toHaveText([
    "All",
    "Spain",
  ]);

  const trianaLink = page.getByRole("link", {
    name: /Triana - Los Remedios .*10K/i,
  });

  await expect(page.getByLabel(/include past races/i)).toBeChecked();
  await expect(trianaLink).toBeVisible();

  await trianaLink.click();
  await expect(page).toHaveURL(
    /\/en\/races\/carrera-triana-los-remedios-10k\/2026\/$/,
  );

  await page.getByRole("link", { name: /Generate share link/i }).click();
  await expect(page).toHaveURL(
    /\/en\/share\/carrera-triana-los-remedios-10k\/2026\/#/,
  );
  await expect(
    page.getByText(/All times are in the race.s local timezone\./i).first(),
  ).toBeVisible();
});

test("race listing server HTML links every edition", async ({ request }) => {
  const response = await request.get("/en/races/");
  const html = await response.text();
  const editions = await getAllRaceEditions();

  expect(response.ok()).toBe(true);
  for (const edition of editions) {
    expect(html).toContain(
      `href="${buildRacePath("en", edition.raceSlug, edition.year)}"`,
    );
  }
});

test("convenience race route redirects to a final edition URL", async ({
  page,
}) => {
  await page.goto("/en/races/barcelona-marathon/");

  await expect(page).toHaveURL(/\/en\/races\/barcelona-marathon\/2027\/$/);
});

test("race discovery localizes country filter labels by locale", async ({
  page,
}) => {
  await page.goto("/es/races/");

  await expect(page.getByLabel("Pa\u00eds").locator("option")).toHaveText([
    "Todas",
    "Espa\u00f1a",
  ]);
});

test("share page stays noindex", async ({ page }) => {
  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );

  const robotsContent = await getMetaContent(page, 'meta[name="robots"]');
  const openGraphImage = await getMetaContent(
    page,
    'meta[property="og:image"]',
  );
  const twitterImage = await getMetaContent(page, 'meta[name="twitter:image"]');

  expect(robotsContent).toBe("noindex,follow");
  expect(openGraphImage).toBe(
    "https://dondeteveo.com/og/en/races/carrera-triana-los-remedios-10k/2026.png",
  );
  expect(twitterImage).toBe(openGraphImage);
});

test("language switch preserves a share fragment", async ({ page }) => {
  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );

  await page.locator("[data-preserve-hash-link]").click();
  await expect(page).toHaveURL(
    /\/es\/share\/carrera-triana-los-remedios-10k\/2026\/#mode=pace&value=05%3A00&name=Pepe$/,
  );
});

test("share page loads leaflet CSS so map tiles render correctly", async ({
  page,
}) => {
  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );

  const tilePane = page.locator(
    '[data-map-mode="spectator"] .leaflet-tile-pane',
  );

  await tilePane.waitFor({ state: "attached" });
  await expect
    .poll(() =>
      tilePane.evaluate((element) => window.getComputedStyle(element).position),
    )
    .toBe("absolute");
});

test("race map requests OpenStreetMap or keyed CARTO tiles", async ({
  page,
}) => {
  // Do not fetch real tiles from CI: only the requested URL matters here.
  await page.route(
    /^https:\/\/(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)\//,
    (route) => route.abort(),
  );
  await page.goto("/en/races/carrera-triana-los-remedios-10k/2026/");
  // The map hydrates with client:visible, so bring it into view first.
  await page.locator("[data-race-map]").scrollIntoViewIfNeeded();

  const tile = page.locator("[data-race-map] img.leaflet-tile").first();
  await tile.waitFor({ state: "attached" });

  // A keyless CARTO URL returns an "API key required" watermark with HTTP
  // 200, so assert the URL shape rather than the response status.
  await expect(tile).toHaveAttribute(
    "src",
    /^(https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png|https:\/\/basemaps\.cartocdn\.com\/rastertiles\/light_all\/\d+\/\d+\/\d+(@2x)?\.png\?key=[^&]+)$/,
  );
});

test("race page emits open graph and twitter metadata", async ({ page }) => {
  await page.goto("/en/races/carrera-triana-los-remedios-10k/2026/");

  const pageTitle = await page.title();
  const openGraphTitle = await getMetaContent(
    page,
    'meta[property="og:title"]',
  );
  const openGraphUrl = await getMetaContent(page, 'meta[property="og:url"]');
  const openGraphType = await getMetaContent(page, 'meta[property="og:type"]');
  const openGraphImage = await getMetaContent(
    page,
    'meta[property="og:image"]',
  );
  const twitterCard = await getMetaContent(page, 'meta[name="twitter:card"]');
  const twitterImage = await getMetaContent(page, 'meta[name="twitter:image"]');

  expect(openGraphTitle).toBe(pageTitle);
  expect(openGraphUrl).toBe(
    "https://dondeteveo.com/en/races/carrera-triana-los-remedios-10k/2026/",
  );
  expect(openGraphType).toBe("website");
  expect(openGraphImage).toBe(
    "https://dondeteveo.com/og/en/races/carrera-triana-los-remedios-10k/2026.png",
  );
  expect(twitterCard).toBe("summary_large_image");
  expect(twitterImage).toBe(openGraphImage);
});

test("share page shows safety margin subtitles for pace and finish plans", async ({
  page,
}) => {
  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );
  await expect(
    page.getByText(/^\(±5mins, \d{2}:\d{2} - \d{2}:\d{2}\)$/).first(),
  ).toBeVisible();

  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=finish&value=00%3A50%3A00&name=Pepe",
  );
  await expect(
    page.getByText(/^\(±5mins, \d{2}:\d{2} - \d{2}:\d{2}\)$/).first(),
  ).toBeVisible();
});

test("share page lets spectators inspect any tapped route point", async ({
  page,
}) => {
  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );

  const map = page.locator('[data-map-mode="spectator"]');

  await map.scrollIntoViewIfNeeded();
  await clickRouteLineCenter(
    page,
    '[data-map-mode="spectator"] .dtv-route-hit-area',
  );

  await expect(page.locator("[data-route-selection-panel]")).toBeVisible();
  await expect(page.locator("[data-route-selection-distance]")).toContainText(
    "km",
  );
  await expect(page.locator("[data-route-selection-time]")).toHaveText(
    /\d{2}:\d{2}/,
  );
  await expect(page.locator("[data-route-selection-time]")).toContainText(/±5/);

  await page.locator("[data-route-selection-dismiss]").click();
  await expect(page.locator("[data-route-selection-panel]")).toHaveCount(0);

  await clickRouteLineCenter(
    page,
    '[data-map-mode="spectator"] .dtv-route-hit-area',
  );
  await expect(page.locator("[data-route-selection-panel]")).toBeVisible();

  const mapBox = await map.boundingBox();

  if (!mapBox) {
    throw new Error("Could not resolve spectator map bounds");
  }

  // The corner outside the fullscreen button, which starts 12px in.
  await map.click({ position: { x: mapBox.width - 5, y: 5 } });
  await expect(page.locator("[data-route-selection-panel]")).toHaveCount(0);

  await page.locator("[data-map-fullscreen-toggle]").click();
  await expect
    .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(true);
  await page.locator("[data-map-fullscreen-toggle]").click();
  await expect
    .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(false);
});

test("share page time cards focus the matching map marker", async ({
  page,
}) => {
  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );

  const mapSection = page.locator("[data-share-map-section]");
  const firstCard = page.locator("[data-predicted-point-card]").first();
  const pointLabel = (await firstCard.locator("h4").textContent())?.trim();
  const initialMapTop = await mapSection.evaluate((element) =>
    Math.round(element.getBoundingClientRect().top),
  );

  await firstCard.click();

  await expect(firstCard).toHaveAttribute("data-selected", "true");
  await expect
    .poll(() =>
      mapSection.evaluate((element) =>
        Math.round(element.getBoundingClientRect().top),
      ),
    )
    .toBeLessThan(initialMapTop);
  await expect
    .poll(() =>
      mapSection.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.top < window.innerHeight && rect.bottom > 0;
      }),
    )
    .toBe(true);
  await expect(page.locator("[data-route-selection-panel]")).toBeVisible();
  await expect(page.locator("[data-route-selection-primary]")).toHaveText(
    pointLabel ?? "",
  );
  await expect(page.locator("[data-point-selection-detail]")).toBeVisible();
  await expect(page.locator("[data-route-selection-distance]")).toHaveCount(0);

  await page.locator("[data-route-selection-dismiss]").click();
  await expect(page.locator("[data-route-selection-panel]")).toHaveCount(0);
  await expect(firstCard).toHaveAttribute("data-selected", "false");
});

test("race detail map shows only distance for tapped route points", async ({
  page,
}) => {
  await page.goto("/en/races/carrera-triana-los-remedios-10k/2026/");

  const map = page.locator('[data-map-mode="distance-only"]');

  await map.scrollIntoViewIfNeeded();
  await clickRouteLineCenter(
    page,
    '[data-map-mode="distance-only"] .dtv-route-hit-area',
  );

  await expect(page.locator("[data-route-selection-panel]")).toBeVisible();
  await expect(page.locator("[data-route-selection-distance]")).toContainText(
    "km",
  );
  await expect(page.locator("[data-route-selection-time]")).toHaveCount(0);
  await expect(page.locator("[data-point-selection-detail]")).toHaveCount(0);
});

test("race detail info fields stay aligned across breakpoints", async ({
  page,
}, testInfo) => {
  await page.goto("/es/races/carrera-triana-los-remedios-5k/2026/");

  const infoGrid = page.locator("[data-race-info-grid]");
  await expect(infoGrid).toBeVisible();
  await expect(infoGrid.locator("[data-race-info-field]")).toHaveCount(3);

  const fieldBoxes = await getFieldBoxes(page);

  expect(fieldBoxes).toHaveLength(3);
  await expectNoHorizontalOverflow(page);

  if (testInfo.project.name.includes("mobile")) {
    expect(
      Math.max(...fieldBoxes.map((box) => box.left)) -
        Math.min(...fieldBoxes.map((box) => box.left)),
    ).toBeLessThan(1);
    expect(fieldBoxes[0]?.top).toBeLessThan(fieldBoxes[1]?.top ?? 0);
    expect(fieldBoxes[1]?.top).toBeLessThan(fieldBoxes[2]?.top ?? 0);
    return;
  }

  expect(
    Math.max(...fieldBoxes.map((box) => box.top)) -
      Math.min(...fieldBoxes.map((box) => box.top)),
  ).toBeLessThan(1);
  expect(fieldBoxes[0]?.left).toBeLessThan(fieldBoxes[1]?.left ?? 0);
  expect(fieldBoxes[1]?.left).toBeLessThan(fieldBoxes[2]?.left ?? 0);
});

test("special race notes appear only for races that define them", async ({
  page,
}) => {
  await page.goto("/en/races/carrera-triana-los-remedios-5k/2026/");
  await expect(page.getByText(/Important race note/i)).toBeVisible();
  await expect(
    page.getByText(/The listed start time is approximate\./i).first(),
  ).toBeVisible();

  await page.goto(
    "/en/share/carrera-triana-los-remedios-5k/2026/#mode=pace&value=05%3A30&name=Pepe",
  );
  await expect(page.getByText(/Important race note/i)).toBeVisible();
  await expect(
    page.getByText(/The listed start time is approximate\./i).first(),
  ).toBeVisible();

  await page.goto("/en/races/carrera-triana-los-remedios-10k/2026/");
  await expect(page.getByText(/Important race note/i)).toHaveCount(0);

  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );
  await expect(page.getByText(/Important race note/i)).toHaveCount(0);
});

test("mobile navigation opens and links work", async ({ page }, testInfo) => {
  test.skip(
    !testInfo.project.name.includes("mobile"),
    "Mobile-only navigation test",
  );

  await page.goto("/en/");
  await expectNoHorizontalOverflow(page);

  const menuToggle = page.locator("[data-mobile-nav-toggle]");

  await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
  await menuToggle.click();
  await expect(menuToggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("[data-mobile-nav-panel]")).toBeVisible();
  await expect(page.getByRole("link", { name: /About/i })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.keyboard.press("Escape");
  await expect(menuToggle).toHaveAttribute("aria-expanded", "false");

  await menuToggle.click();
  await expect(menuToggle).toHaveAttribute("aria-expanded", "true");

  await page.getByRole("link", { name: /About/i }).click();
  await expect(page).toHaveURL(/\/en\/about\/$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /About/i }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.locator("[data-mobile-nav-toggle]").click();
  await page.getByRole("link", { name: /Race discovery/i }).click();
  await expect(page).toHaveURL(/\/en\/races\/$/);
  await expectNoHorizontalOverflow(page);
});

test("mobile share map supports route taps", async ({ page }, testInfo) => {
  test.skip(
    !testInfo.project.name.includes("mobile"),
    "Mobile-only route selection test",
  );

  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );

  const map = page.locator('[data-map-mode="spectator"]');

  await map.scrollIntoViewIfNeeded();
  await clickRouteLineCenter(
    page,
    '[data-map-mode="spectator"] .dtv-route-hit-area',
  );
  await expect(page.locator("[data-route-selection-panel]")).toBeVisible();
  await expect(page.locator("[data-route-selection-distance]")).toContainText(
    "km",
  );
  await expect(page.locator("[data-route-selection-time]")).toHaveText(
    /\d{2}:\d{2}/,
  );
  await expectNoHorizontalOverflow(page);
});

test("404 page shows English content for /en paths", async ({ page }) => {
  await page.goto("/en/nonexistent-page/");

  await expect(page.getByText("404")).toBeVisible();
  await expect(
    page.getByText(/doesn\u2019t exist or may have moved/i),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Go to homepage/i }),
  ).toHaveAttribute("href", "/en/");
  await expect(
    page.getByRole("link", { name: /Find your race/i }),
  ).toHaveAttribute("href", "/en/races/");
});

test("404 page shows Spanish content for /es paths", async ({ page }) => {
  await page.goto("/es/nonexistent-page/");

  await expect(page.getByText("404")).toBeVisible();
  await expect(
    page.getByText(/no existe o puede haberse movido/i),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Ir al inicio/i }),
  ).toHaveAttribute("href", "/es/");
  await expect(
    page.getByRole("link", { name: /Encuentra tu carrera/i }),
  ).toHaveAttribute("href", "/es/races/");
});

test("404 page is noindex", async ({ page }) => {
  await page.goto("/en/nonexistent-page/");

  const robotsContent = await page
    .locator('meta[name="robots"]')
    .getAttribute("content");

  expect(robotsContent).toBe("noindex,follow");
});

test("mobile share time cards scroll to the focused map marker", async ({
  page,
}, testInfo) => {
  test.skip(
    !testInfo.project.name.includes("mobile"),
    "Mobile-only time card focus test",
  );

  await page.goto(
    "/en/share/carrera-triana-los-remedios-10k/2026/#mode=pace&value=05%3A00&name=Pepe",
  );

  const mapSection = page.locator("[data-share-map-section]");
  const firstCard = page.locator("[data-predicted-point-card]").first();
  const pointLabel = (await firstCard.locator("h4").textContent())?.trim();
  const initialMapTop = await mapSection.evaluate((element) =>
    Math.round(element.getBoundingClientRect().top),
  );

  await firstCard.click();

  await expect
    .poll(() =>
      mapSection.evaluate((element) =>
        Math.round(element.getBoundingClientRect().top),
      ),
    )
    .toBeLessThan(initialMapTop);
  await expect
    .poll(() =>
      mapSection.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.top < window.innerHeight && rect.bottom > 0;
      }),
    )
    .toBe(true);
  await expect(page.locator("[data-route-selection-panel]")).toBeVisible();
  await expect(page.locator("[data-route-selection-primary]")).toHaveText(
    pointLabel ?? "",
  );
  await expect(page.locator("[data-point-selection-detail]")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
