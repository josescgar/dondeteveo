import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  createLastmodResolver,
  EDITION_CONTENT_REVISED_AT,
  listEditionDirectories,
  resolveLastmodDate,
  resolveLastmodSources,
} from "./sitemap-lastmod";

describe("missing data folder", () => {
  it("falls back to the build time instead of throwing", () => {
    const root = mkdtempSync(path.join(tmpdir(), "dtv-lastmod-"));
    try {
      const fallback = new Date("2026-11-28T00:00:00Z");

      expect(listEditionDirectories(root).size).toBe(0);
      const resolve = createLastmodResolver(root, fallback);
      expect(
        resolve("https://dondeteveo.com/en/races/valencia-marathon/2026/"),
      ).toBe(fallback.toISOString());
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

const editionDirectories = new Map([
  ["valencia-marathon/2026", "data/es/valencia-marathon/2026"],
]);

describe("resolveLastmodSources", () => {
  it("dates edition pages by their data folder", () => {
    expect(
      resolveLastmodSources(
        "/en/races/valencia-marathon/2026/",
        editionDirectories,
      ),
    ).toEqual(["data/es/valencia-marathon/2026"]);
  });

  it("dates homepages and race listings by the whole catalog", () => {
    expect(resolveLastmodSources("/es/", editionDirectories)).toEqual(["data"]);
    expect(resolveLastmodSources("/en/races/", editionDirectories)).toEqual([
      "data",
    ]);
  });

  it("dates static pages by their page source", () => {
    expect(resolveLastmodSources("/es/privacy/", editionDirectories)).toEqual([
      "src/pages/[locale]/privacy.astro",
    ]);
  });

  it("returns null for unknown routes so the fallback applies", () => {
    expect(
      resolveLastmodSources("/en/races/unknown/2026/", editionDirectories),
    ).toBeNull();
    expect(resolveLastmodSources("/", editionDirectories)).toBeNull();
    expect(
      resolveLastmodSources("/en/somewhere/else/", editionDirectories),
    ).toBeNull();
  });
});

describe("resolveLastmodDate", () => {
  const older = new Date(EDITION_CONTENT_REVISED_AT.getTime() - 1000);
  const newer = new Date(EDITION_CONTENT_REVISED_AT.getTime() + 1000);
  const editionPath = "/es/races/valencia-marathon/2026/";

  it("never dates an edition page before the last edition-wide change", () => {
    expect(resolveLastmodDate(editionPath, older)).toEqual(
      EDITION_CONTENT_REVISED_AT,
    );
  });

  it("keeps a newer edition data commit", () => {
    expect(resolveLastmodDate(editionPath, newer)).toEqual(newer);
  });

  it("keeps the commit date on every other page", () => {
    for (const pathname of ["/es/", "/es/races/", "/es/privacy/"]) {
      expect(resolveLastmodDate(pathname, older)).toEqual(older);
    }
  });
});
