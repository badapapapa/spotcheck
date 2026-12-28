"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addDays, daysBetween } from "@/engine/calendar.ts";
import type { ISODate } from "@/engine/types.ts";
import { convertBetween } from "@/lib/convert.ts";
import {
  latestDeadline,
  MIN_WINDOW_DAYS,
  maxTranches,
  tranchesRange,
  windowError,
} from "@/lib/coverage.ts";
import { loadFx } from "@/lib/data.ts";
import { formatDate } from "@/lib/dates.ts";
import { formatSgdAt } from "@/lib/format.ts";
import { formatNumberText, readNumberField } from "@/lib/number-input.ts";
import { todayCost } from "@/lib/today-cost.ts";
import { LIMITS, serializeState, type PlannerState } from "@/lib/url-state.ts";
import { Breakable } from "./Breakable";
import { CurrencyPicker } from "./CurrencyPicker";
import { HelpTip } from "./HelpTip";
import { TextInput } from "./TextInput";

/** A date problem, and the field it belongs under. */
export type DateIssue = { field: "startDate" | "deadline"; message: string };

type Props = {
  state: PlannerState;
  onChange: (next: PlannerState) => void;
  /** SGD per unit on the start date, for the cost of converting it all. Planner only. */
  spot?: number;
  /** "today", "on 2 Jan 2025"…: when converting it all would happen. */
  convertWhen?: string;
  /** No cost to show (the start date is outside the data): a dash, not a placeholder. */
  noCost?: boolean;
  /**
   * The page's own date rules (the data's first day, Hedging's look-back).
   * A date they reject is shown under its field and never committed.
   */
  checkDates?: (start: ISODate, deadline: ISODate) => DateIssue | undefined;
  /** A problem with the committed dates (e.g. from a link), shown under its field. */
  dateIssue?: DateIssue;
  /** Earliest and latest start the data allows, for the date picker. */
  startRange?: { min?: ISODate; max?: ISODate };
  /** Tells the page whether any field holds a value that isn't valid yet. */
  onValidity?: (invalid: boolean) => void;
  /**
   * "panel": the planner's converter, with the cost of converting it all.
   * "chips": the compact sentence under the Hedging title.
   */
  variant?: "panel" | "chips";
};

type Name =
  "amount" | "startDate" | "deadline" | "tranches" | "spread" | "target";
type Draft = Record<Name, string>;

/** How long typing must pause before a valid number is used. */
const COMMIT_DELAY_MS = 400;

function toDraft(s: PlannerState): Draft {
  return {
    amount: formatNumberText(s.scenario.amount),
    startDate: s.scenario.startDate,
    deadline: s.scenario.deadline,
    tranches: String(s.scenario.tranches),
    spread: pctText(s.scenario.spread),
    target: pctText(s.targetBelowSpot),
  };
}

/** 14 → "14 days", 304 → "10 months" (as lib/dates planLength counts them). */
function spanWords(days: number): string {
  if (days < 28) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.44);
  return `${months} month${months === 1 ? "" : "s"}`;
}

/** 0.005 → "0.5" (no trailing zeros, no float noise). */
const pctText = (fraction: number) =>
  String(Number((fraction * 100).toFixed(4)));

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * "I need [amount] [currency] by [date]", plus the less common settings in a
 * disclosure. Fields keep their own text while you type. A number is used
 * only once the whole entry is valid and typing has paused (or the field
 * loses focus), so typing "15" never passes through 1; until then the
 * results stay on the last valid entry and the page marks them not current.
 */
export function ScenarioForm({
  state,
  onChange,
  spot,
  convertWhen = "today",
  noCost = false,
  checkDates,
  dateIssue,
  startRange,
  onValidity,
  variant = "panel",
}: Props) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => toDraft(state));
  const [errors, setErrors] = useState<Partial<Record<Name, string>>>({});
  const [note, setNote] = useState<string | undefined>();
  const [focused, setFocused] = useState<Name | null>(null);
  const [amountFocusWidth, setAmountFocusWidth] = useState<number | null>(null);
  // The currency picked while its rates load (usually instant: cached).
  const [pendingCurrency, setPendingCurrency] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(
    () => dateIssue?.field === "startDate",
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The state this form last showed or committed. Anything else (a link,
  // back/forward, a new currency, a "start on…" button) brings new values,
  // so the fields start again from the state. Adjusting state while
  // rendering is React's documented pattern for this.
  const key = serializeState(state).toString();
  const [synced, setSynced] = useState(key);
  if (synced !== key) {
    setSynced(key);
    setDraft(toDraft(state));
    setAmountFocusWidth(null);
    setErrors({});
    setNote(undefined);
    setPendingCurrency(null);
  }

  // A date problem arriving from the page (a shared link) opens its field.
  const [seenIssue, setSeenIssue] = useState(dateIssue?.message);
  if (seenIssue !== dateIssue?.message) {
    setSeenIssue(dateIssue?.message);
    if (dateIssue?.field === "startDate") setMoreOpen(true);
  }

  const invalid = Object.values(errors).some(Boolean);
  useEffect(() => onValidity?.(invalid), [invalid, onValidity]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function commit(next: PlannerState) {
    setSynced(serializeState(next).toString());
    onChange(next);
  }

  /**
   * Switching currency keeps the SGD value of the amount: 15,000 USD becomes
   * about 394,000,000 VND, not 15,000 VND (S$0.73). Only a user's change does
   * this; a shared URL is always taken as written.
   */
  async function changeCurrency(code: string) {
    if (code === state.scenario.currency) return;
    setPendingCurrency(code);
    const { currency: from, amount, startDate } = state.scenario;
    let next = amount;
    try {
      const [a, b] = await Promise.all([loadFx(from), loadFx(code)]);
      // The same conversion as Hedging's "Switch to USD" (convertBetween).
      next = convertBetween(amount, a, b, startDate).amount;
    } catch {
      // Rates unavailable (or the start is before this currency's data):
      // keep the number as typed rather than block the switch.
    }
    // Not commit(): the new amount has to replace the field's text.
    onChange({
      ...state,
      scenario: { ...state.scenario, currency: code, amount: next },
    });
  }

  /** The state with this field's value, or the error to show under it. */
  function read(
    name: Name,
    d: Draft,
  ):
    | { ok: true; next: PlannerState; note?: string }
    | { ok: false; message: string; field?: Name } {
    const s = state.scenario;
    switch (name) {
      case "amount": {
        const r = readNumberField(d.amount, {
          ...LIMITS.amount,
          range: `Enter an amount from ${formatNumberText(LIMITS.amount.min)} to ${formatNumberText(LIMITS.amount.max)}.`,
        });
        return r.ok
          ? {
              ok: true,
              next: { ...state, scenario: { ...s, amount: r.value } },
            }
          : r;
      }
      case "tranches": {
        const max = maxTranches(s.startDate, s.deadline);
        const r = readNumberField(d.tranches, {
          min: 1,
          max,
          integer: true,
          range: tranchesRange(s.startDate, s.deadline),
        });
        return r.ok
          ? {
              ok: true,
              next: { ...state, scenario: { ...s, tranches: r.value } },
            }
          : r;
      }
      case "spread": {
        const r = readNumberField(d.spread, {
          min: LIMITS.spreadPct.min,
          max: LIMITS.spreadPct.max,
          range: `Enter ${LIMITS.spreadPct.min}–${LIMITS.spreadPct.max}%.`,
        });
        return r.ok
          ? {
              ok: true,
              next: { ...state, scenario: { ...s, spread: r.value / 100 } },
            }
          : r;
      }
      case "target": {
        const r = readNumberField(d.target, {
          min: LIMITS.targetPct.min,
          max: LIMITS.targetPct.max,
          range: `Enter ${LIMITS.targetPct.min}–${LIMITS.targetPct.max}%.`,
        });
        return r.ok
          ? { ok: true, next: { ...state, targetBelowSpot: r.value / 100 } }
          : r;
      }
      case "startDate":
      case "deadline": {
        if (!ISO.test(d[name])) return { ok: false, message: "Pick a date." };
        const start = d.startDate;
        const deadline = d.deadline;
        // A rule about one date goes under that date; a rule about the pair
        // goes under the one being edited.
        const pair = windowError(start, deadline);
        if (pair) return { ok: false, message: pair };
        const page = checkDates?.(start, deadline);
        if (page)
          return { ok: false, message: page.message, field: page.field };
        // A shorter plan has room for fewer conversions (3 days apart).
        const room = maxTranches(start, deadline);
        const tranches = Math.min(s.tranches, room);
        return {
          ok: true,
          next: {
            ...state,
            scenario: { ...s, startDate: start, deadline, tranches },
          },
          note:
            tranches < s.tranches
              ? `Lowered to ${tranches}: conversions are at least 3 days apart.`
              : undefined,
        };
      }
    }
  }

  function update(name: Name, value: string) {
    if (name === "amount") setAmountFocusWidth(null);
    const d = { ...draft, [name]: value };
    setDraft(d);
    if (timer.current) clearTimeout(timer.current);
    const r = read(name, d);
    const dates = name === "startDate" || name === "deadline";
    if (!r.ok) {
      const field = r.field ?? name;
      // Fixing one date can clear the other's error.
      setErrors((e) => ({
        ...e,
        ...(dates ? { startDate: undefined, deadline: undefined } : {}),
        [field]: r.message,
      }));
      return;
    }
    setErrors((e) => ({
      ...e,
      [name]: undefined,
      ...(dates ? { startDate: undefined, deadline: undefined } : {}),
    }));
    if (dates) {
      // A picked date is complete: use it at once.
      if (r.note) {
        setNote(r.note);
        setDraft({ ...d, tranches: String(r.next.scenario.tranches) });
      }
      commit(r.next);
      return;
    }
    timer.current = setTimeout(() => commit(r.next), COMMIT_DELAY_MS);
  }

  function focusAmount(input: HTMLInputElement) {
    setFocused("amount");
    if (errors.amount) return;
    const original = input.value;
    const plain = original.replaceAll(",", "");
    if (plain === original) return;

    // Straight after the focus event, never on a timer: a key pressed before
    // a timer ran would still land in the grouped text ("9,0000"). By then a
    // script's own selection is set, so it is carried over; a tap or Tab sets
    // its caret or selection afterwards, on the plain text.
    queueMicrotask(() => {
      if (document.activeElement !== input || input.value !== original) return;
      const offset = (position: number | null) =>
        original.slice(0, position ?? original.length).replaceAll(",", "")
          .length;
      const start = offset(input.selectionStart);
      const end = offset(input.selectionEnd);
      const direction = input.selectionDirection ?? undefined;
      flushSync(() => {
        setAmountFocusWidth(original.length);
        setDraft((d) => ({ ...d, amount: plain }));
      });
      input.setSelectionRange(start, end, direction);
    });
  }

  /** Leaving a field uses its value at once and tidies its text. */
  function blur(name: Name) {
    setFocused(null);
    if (name === "amount") setAmountFocusWidth(null);
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      const r = read(name, draft);
      if (r.ok) commit(r.next);
    }
    if (name === "amount" && !errors.amount) {
      const r = readNumberField(draft.amount, { ...LIMITS.amount, range: "" });
      if (r.ok) setDraft((d) => ({ ...d, amount: formatNumberText(r.value) }));
    }
  }

  const shownError = (name: Name) =>
    errors[name] ??
    (dateIssue && dateIssue.field === name ? dateIssue.message : undefined);

  const field = (name: Name) => {
    const error = shownError(name);
    return {
      id: `${id}-${name}`,
      value: draft[name],
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${id}-${name}-error` : `${id}-${name}-help`,
    };
  };

  const errorText = (name: Name) => {
    const error = shownError(name);
    return error ? (
      <p
        id={`${id}-${name}-error`}
        className="text-sm text-destructive"
        data-testid={`error-${name}`}
      >
        {error}
      </p>
    ) : null;
  };

  const s = state.scenario;
  const currency = pendingCurrency ?? s.currency;
  const chips = variant === "chips";
  const cost = spot === undefined ? undefined : todayCost(s, spot);
  const conversions = `${s.tranches} conversion${s.tranches === 1 ? "" : "s"}`;
  // The amount as read, while the text is written another way ("15000").
  const amountRead = readNumberField(draft.amount, {
    ...LIMITS.amount,
    range: "",
  });
  const echo =
    focused === "amount" &&
    amountFocusWidth === null &&
    amountRead.ok &&
    formatNumberText(amountRead.value) !== draft.amount.trim()
      ? `= ${currency} ${formatNumberText(amountRead.value)}`
      : undefined;
  // The deadline as typed, in words, with the plan's length.
  const shownDeadline = ISO.test(draft.deadline) ? draft.deadline : s.deadline;
  const shownStart = ISO.test(draft.startDate) ? draft.startDate : s.startDate;
  const days = daysBetween(shownStart, shownDeadline);
  const deadlineText =
    days > 0
      ? `${formatDate(shownDeadline)}, ${spanWords(days)} from ${formatDate(shownStart)}`
      : formatDate(shownDeadline);
  const deadlineMin = ISO.test(draft.startDate)
    ? addDays(draft.startDate, MIN_WINDOW_DAYS)
    : undefined;
  const deadlineMax = ISO.test(draft.startDate)
    ? latestDeadline(draft.startDate)
    : undefined;
  // Beside "More options". Hedging uses only the start date and spread, so
  // its line and fields leave out the planner-only settings.
  const settings = chips
    ? `from ${formatDate(s.startDate)}, ${pctText(s.spread)}% fee`
    : `${conversions}, from ${formatDate(s.startDate)}, ${pctText(s.spread)}% fee, ${pctText(state.targetBelowSpot)}% target`;

  return (
    <form
      className={chips ? "max-w-3xl space-y-2" : "space-y-4 sm:space-y-6"}
      onSubmit={(e) => e.preventDefault()}
      aria-label="Scenario"
    >
      {/* Which way the money goes: SpotCheck only converts from SGD, so
          this is a statement, not a swap control. The second code follows
          the currency picker. */}
      <p
        // Its own gap: the form's space-y sets each child's bottom margin.
        className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground sm:mb-4"
        data-testid="direction"
      >
        You pay <span className="code-pill">SGD</span>
        {/* Read as "You pay SGD, you need USD"; the arrow is decoration. */}
        <span className="sr-only">,</span>{" "}
        <ArrowRight aria-hidden className="size-4" />
        you need <span className="code-pill">{currency}</span>
      </p>
      {/* Two groups so a phone wraps "by [date]" onto its own line, never
          mid-group; wider screens keep the sentence on one line. */}
      <p className="t-data-m flex flex-wrap items-center gap-x-2.5 gap-y-2 text-ink">
        <span className="flex max-w-full min-w-0 flex-wrap items-center gap-2 whitespace-nowrap">
          I need
          <TextInput
            {...field("amount")}
            onText={(text) => update("amount", text)}
            onFocus={(e) => focusAmount(e.currentTarget)}
            onBlur={() => blur("amount")}
            aria-describedby={
              shownError("amount")
                ? `${id}-amount-error`
                : echo
                  ? `${id}-amount-echo`
                  : undefined
            }
            aria-label={`Amount needed (${s.currency})`}
            inputMode="decimal"
            type="text"
            autoComplete="off"
            spellCheck={false}
            className="field-chip max-w-full text-right tabular-nums"
            // Grows with the number so the sentence stays tidy.
            style={{
              width: `calc(${Math.max(4, amountFocusWidth ?? draft.amount.length) + 0.5}ch + 28px)`,
            }}
          />
          <CurrencyPicker value={currency} onChange={changeCurrency} />
        </span>
        <span
          className={`flex max-w-full min-w-0 flex-wrap items-center gap-2 whitespace-nowrap ${
            chips ? "" : "max-sm:basis-full"
          }`}
        >
          by
          <TextInput
            {...field("deadline")}
            onText={(text) => update("deadline", text)}
            onFocus={() => setFocused("deadline")}
            onBlur={() => blur("deadline")}
            aria-describedby={
              shownError("deadline")
                ? `${id}-deadline-error`
                : `${id}-deadline-text`
            }
            aria-label="Needed by"
            type="date"
            min={deadlineMin}
            max={deadlineMax}
            // Sized to the date it shows, so the sentence fits on one line.
            className="field-chip w-[calc(9.2em+28px)] max-w-full tabular-nums"
          />
        </span>
      </p>
      {errorText("amount")}
      {echo && !shownError("amount") && (
        <p
          id={`${id}-amount-echo`}
          className="text-sm text-muted-foreground tabular-nums"
          data-testid="amount-echo"
        >
          {echo}
        </p>
      )}
      {errorText("deadline")}
      {/* The deadline in words. A native date field shows the browser's
          own format (01/09/2027 is 1 Sep in Singapore but 9 Jan in the US),
          so the date is also written out here, as it is typed. */}
      {!shownError("deadline") && (
        <p
          id={`${id}-deadline-text`}
          className={`t-small text-muted-foreground tabular-nums ${chips ? "" : "-mt-3 sm:-mt-4"}`}
          data-testid="deadline-text"
        >
          {deadlineText}
        </p>
      )}

      {!chips && (
        // The baseline every strategy is measured against: converting it all
        // on the start date (equal to the All at once result). Same height
        // loaded or not.
        <div className="border-t pt-3 sm:pt-4">
          {/* Wraps only when a huge figure (or 200% text) can't fit beside
              its label; the figure then keeps to the right. */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="t-label" data-testid="convert-when">
              {noCost
                ? "Converting it all"
                : `Converting it all ${convertWhen}`}
            </p>
            {noCost ? (
              <p className="t-data-m text-muted-foreground">–</p>
            ) : cost ? (
              <p
                className={`t-data-m tabular-nums ${invalid ? "text-muted-foreground" : ""}`}
                data-testid="today-cost"
              >
                <Breakable>
                  {formatSgdAt(cost.withSpread, cost.withSpread)}
                </Breakable>
              </p>
            ) : (
              // Invisible text of the same shape, so the row has the same
              // baseline and height before and after the rate arrives.
              <p aria-hidden className="t-data-m">
                <span className="skeleton text-transparent">S$00,000</span>
              </p>
            )}
          </div>
          <p
            className="t-small mt-1 min-h-5 text-right text-muted-foreground tabular-nums"
            data-testid="today-cost-note"
          >
            {cost &&
              (invalid ? (
                // A field holds a value that isn't valid yet: the figure is
                // still the last valid entry's, and says so.
                `For ${s.currency} ${formatNumberText(s.amount)}, your last valid entry`
              ) : (
                <>
                  <Breakable>
                    {formatSgdAt(cost.mid, cost.withSpread)}
                  </Breakable>{" "}
                  at mid rate
                  <HelpTip term="the mid rate" inline>
                    The midpoint between the prices banks buy and sell a
                    currency at, before any fees. Every rate in SpotCheck is a
                    mid rate; your exchange fee is added on top.
                  </HelpTip>
                  before your {pctText(s.spread)}% fee
                </>
              ))}
          </p>
        </div>
      )}

      <details
        open={moreOpen}
        onToggle={(e) => setMoreOpen(e.currentTarget.open)}
        className={chips ? "" : "-mt-2"}
      >
        <summary className="disclosure flex min-h-11 cursor-pointer list-none flex-wrap content-center items-center gap-x-2 text-ui [&::-webkit-details-marker]:hidden">
          <span className="disclosure-label font-medium whitespace-nowrap text-accent">
            More options
          </span>
          <span className="short-line min-w-0 flex-1 truncate text-sm text-muted-foreground tabular-nums">
            {settings}
          </span>
          <ChevronDown
            aria-hidden
            className={`ml-auto size-4 shrink-0 text-muted-foreground transition-transform ${
              moreOpen ? "rotate-180" : ""
            }`}
          />
          {/* The same words again for larger text, so hidden from screen
              readers, who already have them above. */}
          <span
            aria-hidden
            className="full-lines basis-full text-sm text-muted-foreground tabular-nums"
          >
            {settings}
          </span>
        </summary>
        <div className="grid gap-x-4 gap-y-4 pt-3 pb-1 sm:grid-cols-2">
          {!chips && (
            <Field
              id={`${id}-tranches`}
              label="Most conversions you'd make"
              help={note ?? "Used by the equal-tranches strategy."}
              error={errorText("tranches")}
            >
              <TextInput
                {...field("tranches")}
                onText={(text) => update("tranches", text)}
                onFocus={() => setFocused("tranches")}
                onBlur={() => blur("tranches")}
                inputMode="numeric"
                type="text"
                autoComplete="off"
                className="field-input"
              />
            </Field>
          )}
          <Field
            id={`${id}-startDate`}
            label="Start converting from"
            help={
              ISO.test(draft.startDate)
                ? `${formatDate(draft.startDate)}, the first day of your plan.`
                : "The first day of your plan."
            }
            error={errorText("startDate")}
          >
            <TextInput
              {...field("startDate")}
              onText={(text) => update("startDate", text)}
              onFocus={() => setFocused("startDate")}
              onBlur={() => blur("startDate")}
              type="date"
              min={startRange?.min}
              max={startRange?.max}
              className="field-input"
            />
          </Field>
          <Field
            id={`${id}-spread`}
            label="Exchange fee (spread, %)"
            help="What your bank or money changer adds on top of the mid rate."
            error={errorText("spread")}
          >
            <TextInput
              {...field("spread")}
              onText={(text) => update("spread", text)}
              onFocus={() => setFocused("spread")}
              onBlur={() => blur("spread")}
              inputMode="decimal"
              type="text"
              autoComplete="off"
              className="field-input"
            />
          </Field>
          {!chips && (
            <Field
              id={`${id}-target`}
              label="Rate you'd wait for (target)"
              help="% below the starting rate. Used by the Target rate strategy."
              error={errorText("target")}
            >
              <TextInput
                {...field("target")}
                onText={(text) => update("target", text)}
                onFocus={() => setFocused("target")}
                onBlur={() => blur("target")}
                inputMode="decimal"
                type="text"
                autoComplete="off"
                className="field-input"
              />
            </Field>
          )}
        </div>
      </details>
    </form>
  );
}

function Field({
  id,
  label,
  help,
  error,
  children,
}: {
  id: string;
  label: string;
  help: string;
  error: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="t-small font-medium">
        {label}
      </label>
      {children}
      {error ?? (
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}
