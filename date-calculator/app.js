/* -------------------------------------------------------------
   Date Calculator — Alpine component
   Relies on shared/date-utils.js being loaded first for formatDate,
   resolveDateField, applyOffset, daysBetween, formatWeeksAndDays,
   formatMonthsAndDays.
   ------------------------------------------------------------- */

// A bare four-digit year, e.g. "2026", means January 1 of that year.
// Date-calculator only: kept out of the shared resolveDateField so
// fields like the pregnancy calculator's LMP don't silently accept it.
const YEAR_ONLY_PATTERN = /^\d{4}$/;

/**
 * Like resolveDateField, but also accepts a bare four-digit year
 * as January 1 of that year, and a bare "t" as "t+0".
 * @param {string} rawValue
 * @param {Date} [referenceDate]
 * @returns {Date|null}
 */
function resolveCalculatorDate(rawValue, referenceDate) {
  let raw = (rawValue || "").trim();
  // A bare "t" is shorthand for "t+0": today in the base field, the
  // base date itself in the second field.
  if (raw.toLowerCase() === "t") raw = "t+0";
  if (YEAR_ONLY_PATTERN.test(raw)) {
    const date = new Date(2000, 0, 1);
    // setFullYear, not the constructor, so years 0000–0099 aren't
    // read as 1900–1999.
    date.setFullYear(Number(raw));
    return date;
  }
  return resolveDateField(raw, referenceDate);
}

/**
 * Formats the span between two dates as a "XyYd" years+days string:
 * whole calendar years (same calendar-year arithmetic as the "y"
 * offset, Feb 29 clamping to Feb 28) plus the leftover days.
 * @param {Date} start - the earlier date
 * @param {Date} end - the later date
 * @returns {string}
 */
function formatYearsAndDays(start, end) {
  let years = end.getFullYear() - start.getFullYear();
  if (applyOffset(start, { unit: "y", amount: years }) > end) years -= 1;
  const days = daysBetween(applyOffset(start, { unit: "y", amount: years }), end);
  return `${years}y${days}d`;
}

/**
 * Alpine component for the Date Calculator page.
 * Exposed on window so the inline x-data="dateCalculator()" call
 * in index.html can find it.
 */
function dateCalculator() {
  return {
    baseDateInput: formatDate(new Date()),
    secondDateInput: "",
    errorMessage: "",
    baseDateDisplay: "",
    secondDateDisplay: "",
    differenceSummary: "",
    yearsDisplay: "",
    monthsDisplay: "",
    weeksDisplay: "",
    daysDisplay: "",

    get hasResult() {
      return this.secondDateDisplay !== "" && this.errorMessage === "";
    },

    /**
     * Live preview only. Reads both fields as typed but never writes
     * back to them, so the user's cursor and in-progress text (like
     * "t+" before the digits land) are never disturbed mid-keystroke.
     */
    calculate() {
      this.errorMessage = "";
      this.baseDateDisplay = "";
      this.secondDateDisplay = "";
      this.differenceSummary = "";
      this.yearsDisplay = "";
      this.monthsDisplay = "";
      this.weeksDisplay = "";
      this.daysDisplay = "";

      const baseDate = resolveCalculatorDate(this.baseDateInput);
      if (!baseDate) {
        this.errorMessage =
          "Enter the starting date as MM/DD/YYYY, a year like 2026, or an offset like t+5 from today.";
        return;
      }

      if (!this.secondDateInput.trim()) {
        // Nothing to calculate yet; not an error state.
        return;
      }

      const secondDate = resolveCalculatorDate(this.secondDateInput, baseDate);
      if (!secondDate) {
        this.errorMessage =
          "Enter the second date as MM/DD/YYYY, a year like 2026, or an offset like t+5 from the base date.";
        return;
      }

      const diffDays = daysBetween(baseDate, secondDate);
      const absDays = Math.abs(diffDays);

      this.baseDateDisplay = formatDate(baseDate);
      this.secondDateDisplay = formatDate(secondDate);
      this.differenceSummary =
        diffDays === 0
          ? "The second date is the same as the base date."
          : `The second date is ${absDays} day${absDays === 1 ? "" : "s"} ${diffDays > 0 ? "after" : "before"} the base date.`;
      this.yearsDisplay = diffDays >= 0
        ? formatYearsAndDays(baseDate, secondDate)
        : formatYearsAndDays(secondDate, baseDate);
      this.monthsDisplay = formatMonthsAndDays(absDays);
      this.weeksDisplay = formatWeeksAndDays(absDays);
      this.daysDisplay = String(absDays);
    },

    /**
     * Commits the base-date field: called on blur or Enter, never
     * on every keystroke. If the field holds an offset like "t+5" or
     * a bare year like "2026", rewrites it to the literal resolved
     * date (e.g. "07/09/2026", "01/01/2026") so the field always
     * settles on a real date once the user is done editing it.
     */
    commitBaseDate() {
      const resolved = resolveCalculatorDate(this.baseDateInput);
      if (resolved) {
        this.baseDateInput = formatDate(resolved);
      }
      this.calculate();
    },

    /**
     * Commits the second-date field: same idea as commitBaseDate(),
     * but an offset here resolves relative to the base date rather
     * than today.
     */
    commitSecondDate() {
      const baseDate = resolveCalculatorDate(this.baseDateInput);
      if (baseDate) {
        const resolved = resolveCalculatorDate(this.secondDateInput, baseDate);
        if (resolved) {
          this.secondDateInput = formatDate(resolved);
        }
      }
      this.calculate();
    },
  };
}