/**
 * Prints where two courses part, so the scout-races skill can tell the same
 * course from a different one, and can say in an issue where they differ.
 *
 * Usage: node scripts/compare-routes.ts <a/route.geojson> <b/route.geojson>
 *
 * It reports the course only, not its direction: a course run the other way
 * round counts as the same.
 */
import { readFile } from "node:fs/promises";

import { routeFeatureCollectionSchema } from "../src/lib/races/schemas.ts";
import {
  divergingStretches,
  formatStretch,
  SAME_COURSE_TOLERANCE_KM,
} from "./compare-routes/compare-routes.logic.ts";
import { lineLengthKm, type Position } from "./lib/geo.ts";

const USAGE =
  "Usage: node scripts/compare-routes.ts <a/route.geojson> <b/route.geojson>";

const readLine = async (file: string): Promise<Position[]> => {
  const route = routeFeatureCollectionSchema.parse(
    JSON.parse(await readFile(file, "utf8")),
  );
  const [feature] = route.features;
  if (route.features.length !== 1 || !feature) {
    throw new Error(`${file} must hold exactly one route`);
  }
  return feature.geometry.coordinates.map(([longitude, latitude]): Position => [
    longitude,
    latitude,
  ]);
};

const run = async (): Promise<void> => {
  const files = process.argv.slice(2);
  if (files.length !== 2) throw new Error(USAGE);
  const [a, b] = await Promise.all(files.map(readLine));
  const fromA = divergingStretches(a, b);
  const fromB = divergingStretches(b, a);
  const metres = SAME_COURSE_TOLERANCE_KM * 1000;

  console.log(
    `Lengths: A ${lineLengthKm(a).toFixed(3)} km, B ${lineLengthKm(b).toFixed(3)} km`,
  );
  if (fromA.length + fromB.length === 0) {
    console.log(`Result: same course (never more than ${metres} m apart)`);
    return;
  }
  console.log(`Result: different course (more than ${metres} m apart)`);
  for (const [name, stretches] of [
    ["A", fromA],
    ["B", fromB],
  ] as const) {
    console.log(`Along ${name}:`);
    for (const stretch of stretches) {
      console.log(`- ${formatStretch(stretch)}`);
    }
    if (stretches.length === 0) console.log("- (no stretch)");
  }
};

run().catch((error: unknown) => {
  console.error(
    `compare-routes failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
