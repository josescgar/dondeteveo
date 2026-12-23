import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import { ProvisionalNotice } from "../../components/ProvisionalNotice";
import { Tooltip } from "../../components/Tooltip";
import type { Locale } from "../../lib/config";
import { formatDistance, formatRaceDate } from "../../lib/format";
import { getDictionary } from "../../lib/i18n";
import type { RaceEdition } from "../../lib/races/catalog";
import { getPointSummaries, resolveStartBasis } from "../../lib/races/points";
import { getProvisionalFacts } from "../../lib/races/provisional";
import {
  DEFAULT_PACE_VALUE,
  parseShareState,
} from "../../lib/share/share-state";
import { stripPointKindPrefix } from "../../lib/races/edition-page";
import { UnrollingCourseLine } from "../course-line/UnrollingCourseLine";
import RaceMapIsland from "../race-map/RaceMapIsland";
import {
  buildPredictedPoints,
  buildPredictedRouteSelection,
  buildStartBasisNotice,
  resolvePaceMinutesPerKm,
} from "./share-view.logic";

type Props = {
  locale: Locale;
  edition: RaceEdition;
};

export default function ShareExperienceIsland({ locale, edition }: Props) {
  const dictionary = getDictionary(locale);
  const [fragment, setFragment] = useState("");
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [currentHref, setCurrentHref] = useState("");
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [focusedPointRequestNonce, setFocusedPointRequestNonce] = useState(0);
  const mapSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const syncFragment = () => {
      setFragment(window.location.hash);
      setCurrentHref(window.location.href);
    };
    syncFragment();
    window.addEventListener("hashchange", syncFragment);

    return () => window.removeEventListener("hashchange", syncFragment);
  }, []);

  useEffect(() => {
    if (typeof navigator.share === "function") {
      setCanShare(true);
    }
  }, []);

  useEffect(() => {
    setCopied(false);
    setShared(false);
  }, [fragment]);

  const getScrollBehavior = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";

  const handleTimingCardSelect = useCallback((pointId: string) => {
    setSelectedPointId(pointId);
    setFocusedPointRequestNonce((current) => current + 1);
    mapSectionRef.current?.scrollIntoView({
      behavior: getScrollBehavior(),
      block: "start",
      inline: "nearest",
    });
  }, []);

  const handleMapSelectionChange = useCallback(
    (
      selection:
        | {
            kind: "route";
          }
        | {
            kind: "marker";
            id: string;
          }
        | null,
    ) => {
      setSelectedPointId(selection?.kind === "marker" ? selection.id : null);
    },
    [],
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleShare = () => {
    navigator
      .share({ url: window.location.href })
      .then(() => {
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      })
      .catch(() => {
        // User cancelled the share sheet — ignore silently
      });
  };

  const shareState = useMemo(() => parseShareState(fragment), [fragment]);

  useEffect(() => {
    const nameSlot = document.getElementById("share-h1-name-slot");
    if (!nameSlot) return;

    if (!shareState?.name) {
      nameSlot.textContent = "";
      nameSlot.setAttribute("style", "");
      return;
    }

    nameSlot.textContent =
      locale === "es" ? `a ${shareState.name} ` : `${shareState.name} `;
    nameSlot.setAttribute(
      "style",
      "color: var(--color-accent); opacity: 0; transition: opacity 600ms ease-out;",
    );

    requestAnimationFrame(() => {
      nameSlot.setAttribute(
        "style",
        "color: var(--color-accent); opacity: 1; transition: opacity 600ms ease-out;",
      );
    });
  }, [locale, shareState?.name]);

  const startBasis = useMemo(
    () => resolveStartBasis(edition.meta, shareState?.wave),
    [edition.meta, shareState?.wave],
  );
  const effectiveStartTime = startBasis.startTime;
  const startBasisNotice = buildStartBasisNotice(
    dictionary,
    startBasis,
    edition.meta.timezone,
  );
  const points = useMemo(
    () => getPointSummaries(edition.points),
    [edition.points],
  );
  const provisionalFacts = useMemo(
    () => getProvisionalFacts(edition.meta.provisional),
    [edition.meta.provisional],
  );
  const paceMinutesPerKm = useMemo(
    () =>
      shareState
        ? resolvePaceMinutesPerKm(shareState, edition.meta.distanceKm)
        : null,
    [edition.meta.distanceKm, shareState],
  );
  const predictedPoints = useMemo(
    () =>
      paceMinutesPerKm
        ? buildPredictedPoints(points, paceMinutesPerKm, effectiveStartTime)
        : [],
    [effectiveStartTime, paceMinutesPerKm, points],
  );
  const hasCheerPoints = predictedPoints.some(
    (point) => point.kind === "cheer-point",
  );
  const formatDayOffset = (n: number) => {
    if (n < 0) {
      return `D${n}`;
    }

    return dictionary.dayOffsetLabel.replace("{n}", String(n));
  };
  const formatPointTime = (time: string, dayOffset: number) =>
    dayOffset !== 0 ? `${time} (${formatDayOffset(dayOffset)})` : time;
  const formatSafetyMargin = (point: (typeof predictedPoints)[number]) =>
    dictionary.checkpointSafetyMargin
      .replace("{minutes}", String(point.safetyMarginMinutes))
      .replace("{start}", point.earliestTime)
      .replace("{end}", point.latestTime);
  const formatPredictedRouteTime = useCallback(
    (distanceKm: number) => {
      if (paceMinutesPerKm === null) {
        return null;
      }

      const predicted = buildPredictedRouteSelection(
        distanceKm,
        paceMinutesPerKm,
        effectiveStartTime,
      );

      return `${formatPointTime(predicted.predictedTime, predicted.dayOffset)} · ${dictionary.checkpointSafetyMargin
        .replace("{minutes}", String(predicted.safetyMarginMinutes))
        .replace("{start}", predicted.earliestTime)
        .replace("{end}", predicted.latestTime)}`;
    },
    [
      dictionary.checkpointSafetyMargin,
      dictionary.dayOffsetLabel,
      effectiveStartTime,
      paceMinutesPerKm,
    ],
  );
  const pointDetails = useMemo(
    () =>
      Object.fromEntries(
        predictedPoints.map((point) => [
          point.id,
          `${formatPointTime(point.predictedTime, point.dayOffset)} · ${formatSafetyMargin(point)}`,
        ]),
      ),
    [
      dictionary.checkpointSafetyMargin,
      dictionary.dayOffsetLabel,
      predictedPoints,
    ],
  );

  if (!shareState) {
    return (
      <div class="card-surface">
        <div class="text-muted font-mono text-[10px] tracking-[0.3em] uppercase">
          {dictionary.spectatorReady}
        </div>
        <h2 class="font-display text-text mt-2 text-4xl font-bold uppercase">
          {dictionary.sharePageTitle}
        </h2>
        <p class="text-muted mt-3 max-w-2xl font-mono text-base leading-7">
          {dictionary.invalidShareState}
        </p>
      </div>
    );
  }

  return (
    <div class="space-y-5 sm:space-y-8">
      {/* Share URL box */}
      <div>
        <div class="text-muted mb-1 font-mono text-[10px] tracking-[0.3em] uppercase max-sm:sr-only">
          {dictionary.shareLinkTitle}
        </div>
        <div class="border-line bg-surface-raised flex items-center gap-2 border px-3 py-2">
          <input
            type="text"
            readOnly
            value={currentHref}
            class="text-text min-w-0 flex-1 overflow-hidden border-none bg-transparent font-mono text-xs text-ellipsis outline-none"
          />
          <Tooltip
            text={dictionary.copiedToClipboard}
            visible={copied}
            class="shrink-0"
          >
            <button
              type="button"
              onClick={handleCopy}
              class="text-accent cursor-pointer border-none bg-transparent p-1"
              aria-label={dictionary.copyLink}
            >
              {copied ? (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </button>
          </Tooltip>
          {canShare && (
            <Tooltip
              text={dictionary.sharedViaDevice}
              visible={shared}
              class="shrink-0"
            >
              <button
                type="button"
                onClick={handleShare}
                class="text-accent cursor-pointer border-none bg-transparent p-1"
                aria-label={dictionary.shareLink}
              >
                {shared ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                    <polyline points="16 6 12 2 8 6" />
                    <line x1="12" y1="2" x2="12" y2="15" />
                  </svg>
                )}
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Runner header band */}
      <div class="border-line bg-surface border px-4 py-3 sm:px-6 sm:py-5">
        <div class="flex flex-wrap gap-2">
          {shareState.name && (
            <div class="border-line bg-surface-raised text-accent inline-block border px-2 py-1 font-mono text-xs tracking-[0.06em] uppercase sm:px-4 sm:py-1.5 sm:tracking-[0.2em]">
              {dictionary.runnerLabel}: {shareState.name}
            </div>
          )}
          {shareState.wave !== undefined &&
            edition.meta.waves?.[shareState.wave] && (
              <div class="border-line bg-surface-raised text-accent inline-block border px-2 py-1 font-mono text-xs tracking-[0.06em] uppercase sm:px-4 sm:py-1.5 sm:tracking-[0.2em]">
                {dictionary.startWave}:{" "}
                {edition.meta.waves[shareState.wave].label}
              </div>
            )}
          <div class="border-line bg-surface-raised text-accent inline-block border px-2 py-1 font-mono text-xs tracking-[0.06em] uppercase sm:px-4 sm:py-1.5 sm:tracking-[0.2em]">
            {shareState.value
              ? shareState.mode === "pace"
                ? `${dictionary.pace}: ${shareState.value}/km`
                : `${dictionary.finishTime}: ${shareState.value}`
              : `${dictionary.pace}: ${DEFAULT_PACE_VALUE}/km`}
          </div>
        </div>
        <div class="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <div class="text-text font-mono text-sm" data-share-race-date>
            {formatRaceDate(edition.meta.date, locale)}
          </div>
          {/* With a wave, the note above the times already says this. */}
          {startBasisNotice.kind !== "wave" && (
            <div class="text-muted font-mono text-sm">
              <span class="text-text">{dictionary.startTime}:</span>{" "}
              {effectiveStartTime} ({edition.meta.timezone})
            </div>
          )}
          {edition.meta.officialWebsiteUrl && (
            <a
              href={edition.meta.officialWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              class="text-accent font-mono text-xs tracking-[0.2em] uppercase underline underline-offset-4 hover:no-underline"
            >
              {dictionary.officialWebsite} ↗
            </a>
          )}
        </div>
        <ProvisionalNotice
          locale={locale}
          facts={provisionalFacts}
          showShareTimesNote
          class="mt-4"
        />
        {edition.meta.specialNote && (
          <div class="banner-warning mt-4">
            <div class="text-warning font-mono text-[10px] tracking-[0.28em] uppercase">
              // {dictionary.importantRaceNote}
            </div>
            <p class="text-text mt-3 font-mono text-sm leading-6">
              {edition.meta.specialNote}
            </p>
          </div>
        )}
      </div>

      {/* Predicted times: the course as a vertical line of stops */}
      <div>
        <h2 class="text-muted mb-1 font-mono text-[10px] font-normal tracking-[0.3em] uppercase">
          {dictionary.predictedTimes}
        </h2>
        {startBasisNotice.kind !== "wave" && (
          <p class="text-muted font-mono text-xs leading-6">
            {dictionary.allTimesRaceLocal}
          </p>
        )}
        {startBasisNotice.kind === "wave" && (
          <p
            class="text-text font-mono text-sm leading-6"
            data-start-basis="wave"
          >
            {startBasisNotice.text}
          </p>
        )}
        {startBasisNotice.kind === "general-fallback" && (
          <div
            class="banner-warning mt-3"
            role="note"
            data-start-basis="general-fallback"
          >
            <div class="text-warning font-mono text-[10px] tracking-[0.28em] uppercase">
              // {startBasisNotice.title}
            </div>
            <p class="text-text mt-3 font-mono text-sm leading-6">
              {startBasisNotice.text}
            </p>
          </div>
        )}
      </div>

      <div class="grid grid-cols-1 gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start lg:gap-10">
        <UnrollingCourseLine
          route={edition.route}
          distanceKm={edition.meta.distanceKm}
          stops={predictedPoints}
        >
          {predictedPoints.map((point) => {
            const isCheer = point.kind === "cheer-point";
            // Without cheer points every split is a place to stand.
            const isProminent = isCheer || !hasCheerPoints;
            const isSelected = selectedPointId === point.id;
            return (
              <li
                key={point.id}
                class={`course-stop ${isCheer ? "course-stop--cheer" : ""}`}
              >
                <button
                  type="button"
                  class={`course-stop-button group ${isProminent ? "py-4" : "py-2"} ${isSelected ? "bg-surface" : ""}`}
                  data-predicted-point-card
                  data-point-id={point.id}
                  data-selected={isSelected ? "true" : "false"}
                  aria-pressed={isSelected}
                  onClick={() => handleTimingCardSelect(point.id)}
                >
                  <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {isCheer && (
                      <span class="sr-only">
                        {dictionary.cheerPointLabel}:{" "}
                      </span>
                    )}
                    <h4
                      class={
                        isProminent
                          ? "font-display text-text text-2xl leading-tight font-bold uppercase"
                          : "text-muted inline font-mono text-xs leading-5 font-normal"
                      }
                    >
                      {stripPointKindPrefix(
                        point.label,
                        dictionary.cheerPointLabel,
                      )}
                    </h4>{" "}
                    <span class="text-muted font-mono text-xs leading-5 whitespace-nowrap">
                      {formatDistance(point.distanceKm, locale)}
                    </span>{" "}
                    {isProminent && (
                      <span class="text-muted block font-mono text-xs leading-5 sm:inline">
                        {formatSafetyMargin(point)}
                      </span>
                    )}
                  </span>
                  <span
                    class={`shrink-0 font-mono leading-none ${
                      isProminent
                        ? "text-coral-deep text-4xl font-medium tracking-[-0.04em] sm:text-[3.25rem]"
                        : "text-muted text-sm"
                    }`}
                  >
                    {point.predictedTime}
                    {point.dayOffset > 0 && (
                      <span class="text-muted ml-2 font-mono text-xs font-normal tracking-wide">
                        {formatDayOffset(point.dayOffset)}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </UnrollingCourseLine>

        <section
          ref={mapSectionRef}
          class="scroll-mt-6 lg:sticky lg:top-6"
          data-share-map-section
        >
          <RaceMapIsland
            locale={locale}
            route={edition.route}
            points={edition.points}
            raceDistanceKm={edition.meta.distanceKm}
            pointDetails={pointDetails}
            mode="spectator"
            focusedMarkerRequest={
              selectedPointId
                ? {
                    id: selectedPointId,
                    nonce: focusedPointRequestNonce,
                  }
                : undefined
            }
            onSelectionChange={handleMapSelectionChange}
            selectionTimeFormatter={formatPredictedRouteTime}
            heightClass="h-96 lg:h-[min(40rem,calc(100vh-3rem))]"
          />
        </section>
      </div>
    </div>
  );
}
