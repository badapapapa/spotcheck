"use client";

import { ChevronDown, Download, Pencil } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useDeferredValue,
  useState,
  useSyncExternalStore,
} from "react";
import { addDays, daysBetween, rateAsOf } from "@/engine/calendar.ts";
import { findCurrency, fxSourceLabel } from "@/engine/currencies.ts";
import type { ReplayResult } from "@/engine/replay.ts";
import { sampleWindow } from "@/engine/replay.ts";
import { STRATEGY_IDS, type Series, type StrategyId } from "@/engine/types.ts";
import { windowCount } from "@/lib/periods.ts";
import { computeReplay } from "@/lib/compute.ts";
import { latestStart, startDateIssue } from "@/lib/coverage.ts";
import { loadFx } from "@/lib/data.ts";
import { formatDate, planLength } from "@/lib/dates.ts";
import { formatRate } from "@/lib/format.ts";
import {
  convertWhen,
  pastDeadlineNote,
  rateLine,
  rescaledTo,
  startContext,
} from "@/lib/start-context.ts";
import { STRATEGY_STYLE } from "@/lib/strategy-style.ts";
import {
  createPeriodStore,
  usePeriod,
  type PeriodStore,
} from "@/lib/period-store.ts";
import { describeReplay } from "@/lib/summary.ts";
import { trendNote } from "@/lib/trend.ts";
import { useLoad } from "@/lib/use-data.ts";
import { usePlannerState } from "@/lib/use-planner-state.ts";
import {
  restoreOrigin,
  serializeState,
  type PlannerState,
} from "@/lib/url-state.ts";
import { ComparisonTable } from "./ComparisonTable";
import { DistributionChart } from "./DistributionChart";
import { Glance, GlanceProgress, HISTORICAL_CONTEXT } from "./Glance";
import { DataNote } from "./DataNote";
import { LoadError } from "./LoadError";
import { ScenarioForm, type DateIssue } from "./ScenarioForm";
import { ScenarioLink } from "./ScenarioLink";
import { SectionBoundary } from "./SectionBoundary";
import { StrategyGuide } from "./StrategyGuide";

// Both sit well below the first screen, and SamplePath brings in the chart
// library. Loading them just after the page keeps the first paint light;
// their space is held by placeholders of the same size meanwhile.
const OutcomeTimeline = lazy(() =>
  import("./OutcomeTimeline").then((m) => ({ default: m.OutcomeTimeline })),
);
const SamplePath = lazy(() =>
  import("./SamplePath").then((m) => ({ default: m.SamplePath })),
);

/**
 * The planner, after the static question (app/page.tsx). It returns its
 * parts as siblings on the page grid (`.layout`): the converter under the
 * question, the result beside it, then the evidence, the exploration, the
 * strategies and the evidence strip (DESIGN.md §4).
 */
export function Planner() {
  const [state, setState, today] = usePlannerState();
  // Opened with Hedging's "Switch to USD" still in the address: the planner
  // shows the plan from before the switch, as its links do (planQuery).
  useEffect(() => {
    if (state.from) setState(restoreOrigin(state));
  }, [state, setState]);
  // A results section that failed is shown afresh for a new plan.
  const planKey = serializeState(state).toString();
  const { scenario } = state;
  const currency = findCurrency(scenario.currency)!;
  const fx = useLoad(`fx:${scenario.currency}`, () =>
    loadFx(scenario.currency),
  );
  const series = fx.status === "ready" ? fx.data : undefined;
  // A start the data can't answer (before it begins, or years ahead) is
  // explained under the start field instead of priced: the engine has no
  // rate for it, and used to take the whole page down.
  const issue = series
    ? startDateIssue(scenario.startDate, series, scenario.currency, today)
    : undefined;
  const spot =
    series && !issue ? rateAsOf(series, scenario.startDate) : undefined;
  const ctx =
    series && spot
      ? startContext(scenario.startDate, spot.date, series.dates.at(-1)!, today)
      : undefined;
  const checkDates = useCallback(
    (start: string): DateIssue | undefined => {
      const i = series
        ? startDateIssue(start, series, scenario.currency, today)
        : undefined;
      return i && { field: "startDate", message: i.message };
    },
    [series, scenario.currency, today],
  );
  const [formInvalid, setFormInvalid] = useState(false);

  // Replaying ~7,000 windows runs in a Web Worker. The previous result
  // stays on screen (dimmed) until the new one arrives.
  const outcome = useLoad(
    series && !issue ? `replay:${JSON.stringify(state)}` : null,
    async (): Promise<{ result: ReplayResult; for: PlannerState }> => ({
      result: await computeReplay(series!, state.scenario, {
        targetBelowSpot: state.targetBelowSpot,
      }),
      for: state,
    }),
    { keepPrevious: true },
  );
  // A stale result for a different currency would pair the wrong history
  // with the wrong rates, so only keep one for the same currency.
  const ready =
    outcome.status === "ready" &&
    outcome.data.for.scenario.currency === scenario.currency
      ? outcome.data
      : undefined;
  const result = ready?.result;
  const stale = outcome.status === "ready" && outcome.stale === true;
  const deferred = ready?.for ?? state;
  const periodsToCheck = useMemo(
    () => (series && !issue ? windowCount(series, scenario) : undefined),
    [series, scenario, issue],
  );

  // The period picked on the timeline (latest by default), in a store that
  // only the timeline and the period detail read (lib/period-store.ts). A
  // new set of periods starts again from the latest.
  const windowsKey = result
    ? `${result.startDates.length}:${result.windowDays}`
    : "";
  const [periods] = useState(createPeriodStore);

  // One highlighted strategy, shared by every chart and table. Only ever set
  // by the user: hovering or focusing previews it, clicking pins it.
  const [hovered, setActive] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const active = hovered ?? pinned;
  const toggle = (id: string) => setPinned((p) => (p === id ? null : id));
  // Esc unlocks a locked strategy, from anywhere on the page (a popover
  // that handles Esc itself marks the event as handled first).
  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setPinned(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pinned]);

  const converterRef = useRef<HTMLElement>(null);
  const showBar = useScrolledPast(converterRef);
  const length = result ? planLength(result.windowDays) : undefined;
  const trend = useMemo(
    () => (series ? trendNote(series, scenario.currency) : undefined),
    [series, scenario.currency],
  );
  const rescaled = ctx ? rescaledTo(ctx) : "the latest rate";
  const pastDeadline = pastDeadlineNote(scenario.deadline, today);
  /** Moves the plan to the suggested start, keeping its length. */
  const startOn = (start: string) =>
    setState({
      ...state,
      scenario: {
        ...scenario,
        startDate: start,
        deadline: addDays(
          start,
          daysBetween(scenario.startDate, scenario.deadline),
        ),
      },
    });

  return (
    <>
      {/* First in the page order (after the question), so Tab reaches the
          phone's Edit bar at the top of the screen before the content. */}
      {showBar && (
        <SummaryBar
          text={`${scenario.currency} ${scenario.amount.toLocaleString("en-SG")} by ${formatDate(scenario.deadline)}`}
          onEdit={() => {
            const form = converterRef.current;
            // Centred, unless larger text makes it taller than the screen:
            // then its top, where the amount is.
            const tall = form && form.offsetHeight > window.innerHeight;
            form?.scrollIntoView({ block: tall ? "start" : "center" });
            form?.querySelector("input")?.focus();
          }}
        />
      )}
      {/* Screen readers hear when new results arrive, without interruption. */}
      <p className="sr-only" aria-live="polite" data-testid="results-status">
        {result && !stale
          ? `Results updated for ${scenario.currency} ${scenario.amount.toLocaleString("en-SG")}.`
          : ""}
      </p>
      {/* The converter, directly under the question. */}
      <section
        ref={converterRef}
        aria-label="Your plan"
        className="col-main converter-min-h mt-4 self-start rounded-lg border bg-surface p-4 sm:mt-8 sm:p-6 lg:row-start-2"
      >
        <ScenarioForm
          state={state}
          onChange={setState}
          spot={spot?.value}
          convertWhen={ctx ? convertWhen(ctx) : "today"}
          noCost={issue !== undefined || fx.status === "error"}
          checkDates={checkDates}
          dateIssue={issue && { field: "startDate", message: issue.message }}
          startRange={{ min: series?.dates[0], max: latestStart(today) }}
          onValidity={setFormInvalid}
        />
        {pastDeadline && (
          <p className="t-small mt-4" data-testid="past-deadline">
            {pastDeadline}
          </p>
        )}
      </section>

      {/* The answer, beside the question on laptops and under it on phones. */}
      <section
        aria-label="Comparison at a glance"
        className="col-side result-min-h mt-3 self-start rounded-lg border bg-surface p-4 sm:mt-8 sm:p-6 lg:row-span-2 lg:row-start-1 lg:mt-2"
      >
        {fx.status === "error" ? (
          <LoadError message={fx.error} retry={fx.retry} />
        ) : issue ? (
          <div role="alert" data-testid="start-issue">
            <p className="t-h3">No results for this start date</p>
            <p className="mt-2">{issue.message}</p>
            <button
              type="button"
              className="btn-secondary mt-4"
              onClick={() => startOn(issue.suggestedStart)}
            >
              {issue.suggestedStart === today
                ? "Start today instead"
                : `Start on ${formatDate(issue.suggestedStart)} instead`}
            </button>
          </div>
        ) : outcome.status === "error" ? (
          <p role="alert" className="text-negative">
            {outcome.error}. Try a shorter period.
          </p>
        ) : result ? (
          <SectionBoundary what="the results" resetKey={planKey}>
            <div className="fade-in">
              <Glance
                result={result}
                state={state}
                pegged={currency.peggedToSgd === true}
                stale={stale}
                outdated={formInvalid}
                active={active}
                pinned={pinned}
                onHover={setActive}
                onToggle={toggle}
              />
            </div>
          </SectionBoundary>
        ) : (
          <GlanceProgress periods={periodsToCheck} />
        )}
      </section>

      {/* Evidence: the four strategies side by side. */}
      <section
        id="evidence"
        aria-labelledby="evidence-title"
        className="section scroll-mt-6"
      >
        {/* Heading row: title on the left, how to read it on the right. */}
        <div className="lg:grid lg:grid-cols-12 lg:gap-6">
          <h2 id="evidence-title" className="t-h2 lg:col-span-5">
            How the four strategies compared
          </h2>
          <div className="mt-3 lg:col-span-6 lg:col-start-7 lg:mt-0">
            <p className="text-muted-foreground">
              {result && length
                ? `Every ${length} period since ${formatDate(result.firstStart)}, each cost rescaled to ${rescaled}.`
                : `Every past period of the same length as yours, each cost rescaled to ${rescaled}.`}
            </p>
            {spot && ctx && (
              <p className="t-small mt-3 text-muted-foreground">
                <span data-testid="rate-line">
                  {rateLine(ctx, formatRate(spot.value), scenario.currency)}
                </span>{" "}
                SGD per {scenario.currency}: lower = cheaper for you.
              </p>
            )}
            <p
              className="t-small mt-1 text-muted-foreground"
              data-testid="fx-source"
            >
              {fxSourceLabel(currency)}
            </p>
            <DataNote code={scenario.currency} className="mt-3" />
          </div>
        </div>
        <SectionBoundary what="the comparison" resetKey={planKey}>
          <div className="mt-10">
            {result ? (
              // Not current (a newer set is on its way, or a field isn't valid
              // yet): the figures turn muted in place, as in the glance.
              <div
                className="space-y-8"
                data-stale={stale || formInvalid || undefined}
                aria-busy={stale || undefined}
              >
                <DistributionChart
                  result={result}
                  active={active}
                  onActive={setActive}
                  onToggle={toggle}
                />
                <div>
                  <ComparisonTable
                    caption="SGD cost of each strategy across comparable past periods"
                    rowHeader="Strategy"
                    active={active}
                    onActive={setActive}
                    reference="all at once"
                    rows={STRATEGY_IDS.map((id) => ({
                      id,
                      vsReference:
                        id === "lumpSum"
                          ? undefined
                          : result.stats[id].summary.median -
                            result.stats.lumpSum.summary.median,
                      cheaperShare:
                        id === "lumpSum"
                          ? undefined
                          : result.stats[id].beatLumpSum,
                      label: STRATEGY_STYLE[id].label,
                      note: STRATEGY_STYLE[id].subtitle,
                      color: STRATEGY_STYLE[id].color,
                      summary: result.stats[id].summary,
                    }))}
                  />
                </div>
                {/* Laptops: the sentences on the left, how to read the table
                  and what shaped the history on the right (a column that was
                  empty). Phones: the notes first, the sentences folded. */}
                <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-12 lg:gap-6">
                  <div
                    className="t-small space-y-3 text-muted-foreground lg:col-span-5 lg:col-start-8 lg:row-start-1"
                    data-testid="reading-notes"
                  >
                    <p>
                      <span className="font-medium text-ink">
                        Median vs all at once:
                      </span>{" "}
                      the difference from converting it all{" "}
                      {ctx ? convertWhen(ctx) : "today"}; negative = cost less.{" "}
                      <span className="font-medium text-ink">Middle 90%:</span>{" "}
                      from low to high, the range 90% of past periods fell in.{" "}
                      <span className="font-medium text-ink">
                        Most expensive past period:
                      </span>{" "}
                      the highest cost in this history.{" "}
                      <span className="font-medium text-ink">
                        Cheaper than all at once:
                      </span>{" "}
                      the share of past periods that cost less. It is a share of
                      past periods, not a probability.
                    </p>
                    {trend && <p data-testid="trend-note">{trend}</p>}
                    <p className="font-medium text-ink">
                      {HISTORICAL_CONTEXT}{" "}
                      <ScenarioLink href="/how-it-works" className="link">
                        How the history is tested
                      </ScenarioLink>
                    </p>
                  </div>
                  <PlainWords
                    lines={describeReplay(
                      result,
                      deferred.scenario,
                      deferred.targetBelowSpot,
                      ctx,
                    )}
                  />
                </div>
              </div>
            ) : fx.status === "error" || issue ? (
              <p className="text-muted-foreground">
                The comparison appears here once{" "}
                {issue
                  ? "the plan has a start date the data covers"
                  : "the rate history loads"}
                .
              </p>
            ) : (
              <div aria-hidden className="space-y-8">
                <div className="skeleton h-[244px]" />
                <div className="skeleton h-56" />
              </div>
            )}
          </div>
        </SectionBoundary>
      </section>

      {/* Exploration: every past period, then one in detail. */}
      <section
        id="explore"
        aria-labelledby="explore-title"
        // Clear of the phone summary bar (56px) when the glance's "Explore
        // past periods" link jumps here.
        className="bleed mt-16 scroll-mt-14 bg-sunken py-12 lg:mt-24 lg:py-16"
        data-stale={(result && (stale || formInvalid)) || undefined}
      >
        <div className="page">
          <div className="lg:grid lg:grid-cols-12 lg:gap-6">
            <div className="lg:col-span-7">
              <h2 id="explore-title" className="t-h2">
                What if you had converted in another period?
              </h2>
              <p className="mt-3 text-muted-foreground">
                Each line is what a strategy would have cost, at {rescaled}, for
                a plan starting that day. Drag across the chart
                <span className="max-sm:hidden">
                  , or focus it and use the arrow keys,
                </span>{" "}
                to pick a period.
              </p>
            </div>
          </div>
          <SectionBoundary what="these charts" resetKey={planKey}>
            {/* The timeline's measured height at each width (range buttons,
              readout, legend, chart, and on phones the note and month
              buttons). */}
            <div className="mt-8 min-h-[644px] max-[370px]:min-h-[664px] sm:min-h-[588px] md:min-h-[504px] lg:min-h-[460px]">
              {result ? (
                <Suspense
                  fallback={
                    <div
                      aria-hidden
                      className="skeleton h-[644px] bg-paper max-[370px]:h-[664px] sm:h-[588px] md:h-[504px] lg:h-[460px]"
                    />
                  }
                >
                  <Timeline
                    store={periods}
                    windowsKey={windowsKey}
                    result={result}
                    amount={deferred.scenario.amount}
                    active={active}
                    pinned={pinned}
                    onActive={setActive}
                    onToggle={toggle}
                    rescaled={rescaled}
                  />
                </Suspense>
              ) : (
                <div
                  aria-hidden
                  className="skeleton h-[644px] bg-paper max-[370px]:h-[664px] sm:h-[588px] md:h-[504px] lg:h-[460px]"
                />
              )}
            </div>

            <div className="mt-10 border-t pt-8">
              {result && series ? (
                <PeriodDetail
                  store={periods}
                  windowsKey={windowsKey}
                  result={result}
                  series={series}
                  planned={deferred}
                  rescaled={rescaled}
                  outdated={formInvalid}
                />
              ) : (
                <div aria-hidden className="skeleton h-[544px] bg-paper" />
              )}
            </div>
          </SectionBoundary>
        </div>
      </section>

      {/* The strategies, in plain terms. */}
      <section
        aria-labelledby="strategies-title"
        className="mt-16 lg:mt-24 lg:grid lg:grid-cols-12 lg:gap-6"
      >
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-8">
            <h2 id="strategies-title" className="t-h2">
              The four strategies, in plain terms
            </h2>
            <p className="mt-3 text-muted-foreground">
              What each one means you would actually do, and what it trades
              away.
            </p>
          </div>
        </div>
        <div className="mt-6 lg:col-span-8 lg:mt-0">
          <StrategyGuide />
        </div>
      </section>

      {/* Why the result can be trusted, and what it isn't. */}
      <EvidenceStrip
        result={result}
        series={series}
        source={fxSourceLabel(currency)}
      />
    </>
  );
}

/**
 * The trust strip (DESIGN.md §7): how much history sits behind the result,
 * where it comes from and how current it is. Every figure is from the data.
 */
function EvidenceStrip({
  result,
  series,
  source,
}: {
  result?: ReplayResult;
  series?: { dates: string[] };
  source: string;
}) {
  const last = series?.dates.at(-1);
  const first = series?.dates[0];
  const years =
    first && last
      ? Math.floor(
          (Date.parse(last) - Date.parse(first)) / (365.25 * 86_400_000),
        )
      : undefined;
  const figures: [string | undefined, string][] = [
    [years?.toString(), "years of daily exchange rates"],
    [result?.windows.toLocaleString("en-SG"), "comparable periods tested"],
    [
      result?.independentWindows.toLocaleString("en-SG"),
      "separate histories, once overlaps are counted",
    ],
    [last ? formatDate(last) : undefined, "latest rate in the data"],
  ];
  return (
    <section aria-labelledby="trust-title" className="section">
      <h2 id="trust-title" className="t-h2">
        The evidence behind this
      </h2>
      <dl className="mt-8 grid grid-cols-2 gap-y-8 lg:grid-cols-4">
        {figures.map(([value, label], i) => (
          <div
            key={label}
            // Label after the figure in the DOM order screen readers expect
            // (dt, dd), but drawn figure-first.
            className={`flex flex-col-reverse justify-end gap-1 pr-4 ${i % 2 === 1 ? "border-l pl-4" : ""} ${i === 2 ? "lg:border-l" : ""} ${i > 0 ? "lg:pl-6" : ""}`}
          >
            <dt className="t-small text-muted-foreground">{label}</dt>
            <dd className="t-data-l min-h-11 tabular-nums">
              {value ?? <span className="skeleton inline-block h-9 w-24" />}
            </dd>
          </div>
        ))}
      </dl>
      <div className="prose-measure mt-10 space-y-3 text-muted-foreground">
        <p>
          {source} These are mid-market reference rates; your bank&apos;s spread
          is added to every conversion. Past periods show what happened, not
          what comes next: future rates can move in ways this history never did.
        </p>
        <p>
          <ScenarioLink href="/how-it-works">
            How SpotCheck works: the method, the data and its limits
          </ScenarioLink>
        </p>
      </div>
    </section>
  );
}

/** True once the element has scrolled up out of view (phones only). */
function useScrolledPast(ref: React.RefObject<HTMLElement | null>) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) =>
      setPast(!e!.isIntersecting && e!.boundingClientRect.bottom < 0),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return past;
}

/**
 * Phones: once the converter scrolls away, a bar along the top edge keeps
 * the scenario in view, with a way back to edit it.
 */
/** The timeline, reading and setting the selected period in the store. */
function Timeline({
  store,
  windowsKey,
  ...props
}: Omit<
  React.ComponentProps<typeof OutcomeTimeline>,
  "selected" | "onSelect"
> & { store: PeriodStore; windowsKey: string }) {
  const selected = usePeriod(
    store,
    windowsKey,
    props.result.startDates.length - 1,
  );
  return (
    <OutcomeTimeline
      {...props}
      selected={selected}
      onSelect={(index) => store.set({ key: windowsKey, index })}
    />
  );
}

/**
 * The selected period in detail, with its Excel export. While the timeline
 * is scrubbed it follows a deferred copy of the selection, so the
 * timeline's marker and readout stay smooth while the detail catches up.
 */
function PeriodDetail({
  store,
  windowsKey,
  result,
  series,
  planned,
  rescaled,
  outdated = false,
}: {
  store: PeriodStore;
  windowsKey: string;
  result: ReplayResult;
  series: Series;
  /** The state the result was computed for. */
  planned: PlannerState;
  rescaled: string;
  /** A field isn't valid yet: the export is of the last valid entry (F09). */
  outdated?: boolean;
}) {
  const index = useDeferredValue(
    usePeriod(store, windowsKey, result.startDates.length - 1),
  );
  const sample = useMemo(
    () =>
      sampleWindow(series, planned.scenario, result.startDates[index]!, {
        targetBelowSpot: planned.targetBelowSpot,
      }),
    [result, series, planned, index],
  );
  // The same period's costs at the latest rate, as the timeline's readout
  // shows them, so the detail and the readout can be read together.
  const today = useMemo(() => {
    const scale = planned.scenario.amount * result.referenceSpot;
    return {
      scale,
      costs: Object.fromEntries(
        STRATEGY_IDS.map((id) => [
          id,
          result.relativeCosts[id][index]! * scale,
        ]),
      ) as Record<StrategyId, number>,
    };
  }, [result, planned.scenario.amount, index]);

  const [exporting, setExporting] = useState(false);
  async function exportXlsx() {
    setExporting(true);
    try {
      // Loaded on demand: ExcelJS is large and most visitors never export.
      const { downloadWorkbook } = await import("@/lib/xlsx.ts");
      await downloadWorkbook(
        series,
        planned.scenario,
        planned.targetBelowSpot,
        sample,
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h3 className="t-h3">The period starting {formatDate(sample.start)}</h3>
        <button
          type="button"
          className="btn-secondary"
          onClick={exportXlsx}
          disabled={exporting}
        >
          <Download aria-hidden className="size-4" />
          {exporting
            ? "Preparing…"
            : outdated
              ? "Download Excel for that entry"
              : "Download Excel"}
          <span className="sr-only"> of this period</span>
        </button>
      </div>
      <div className="mt-6">
        <Suspense
          fallback={<div aria-hidden className="skeleton h-[544px] bg-paper" />}
        >
          <SamplePath
            fx={series}
            scenario={planned.scenario}
            targetBelowSpot={planned.targetBelowSpot}
            window={sample}
            today={today}
            rescaled={rescaled}
          />
        </Suspense>
      </div>
    </>
  );
}

const WIDE = "(min-width: 64rem)";
const subscribeWide = (onChange: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

/**
 * The results as sentences. Folded on phones, where the table just above
 * already gives every figure; open from 1024px, beside the reading notes.
 * The static HTML has it folded; laptops open it on hydration, far below the
 * first screen, so nothing in view moves.
 */
function PlainWords({ lines }: { lines: string[] }) {
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
  // Once the reader opens or closes it, their choice wins.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? wide;
  return (
    <details
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        if (now !== open) setChosen(now);
      }}
      data-testid="summary"
      className="group prose-measure lg:col-span-7 lg:row-start-1"
    >
      <summary className="disclosure flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 [&::-webkit-details-marker]:hidden">
        <h3 className="t-h3">In plain words</h3>
        <span className="disclosure-label text-ui text-accent group-open:hidden">
          Read as sentences
        </span>
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="mt-2 space-y-3">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </details>
  );
}

function SummaryBar({ text, onEdit }: { text: string; onEdit: () => void }) {
  return (
    // Covers the sticky header, so it carries the disclaimer too (CLAUDE.md
    // rule 3): one is in view at every scroll position.
    <div className="summary-bar fixed inset-x-0 top-0 z-50 border-b bg-paper lg:hidden">
      <div className="page flex h-14 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium tabular-nums">{text}</p>
          <p
            className="text-annotation text-muted-foreground"
            data-testid="bar-disclaimer"
          >
            Not advice
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary shrink-0 px-3"
          onClick={onEdit}
        >
          <Pencil aria-hidden className="size-4" />
          Edit
        </button>
      </div>
    </div>
  );
}

/** The loading shape of the converter and result, for the static page. */
export function PlannerFallback() {
  return (
    <>
      <div
        aria-hidden
        className="col-main converter-min-h mt-4 rounded-lg border bg-surface sm:mt-8 lg:row-start-2"
      />
      <div className="col-side result-min-h mt-3 rounded-lg border bg-surface p-4 sm:mt-8 sm:p-6 lg:row-span-2 lg:row-start-1 lg:mt-2">
        <GlanceProgress />
      </div>
    </>
  );
}
