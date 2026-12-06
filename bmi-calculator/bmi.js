/* -------------------------------------------------------------
   BMI — pure parsing and math (no DOM, no Alpine)
   Weights are kg and heights are cm internally, at full precision.
   Rounding happens only in the format* helpers. Load before app.js.
   See CLAUDE.md in this folder for the spec.
   ------------------------------------------------------------- */

const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;
const MINUS_SIGN = "−";

const NUM = "(\\d+(?:\\.\\d+)?)";
const BMI_PATTERN = new RegExp(`^(?:bmi ?)?${NUM}$`);
// Weight and height fields hold a plain number; the unit comes from
// the field's toggle buttons, never from typed text.
const PLAIN_NUMBER_PATTERN = /^\d*\.?\d+$/;

const ERRORS = {
  notPositive: "Enter a number greater than 0",
  comma: "Use a period for decimals",
  notNumber: "Enter a number, like 72.5",
  heightUnit: "Choose ft/in or cm",
  weightUnit: "Choose kg or lb",
  bmiUnreadable: "Couldn't read this. Try 27.5",
};

/**
 * Lowercases, unifies curly quotes/primes with straight ones,
 * collapses whitespace and drops one trailing period.
 * @param {string} rawValue
 * @returns {string}
 */
function normalizeEntry(rawValue) {
  return (rawValue || "")
    .toLowerCase()
    .replace(/[′’‘]/g, "'")
    .replace(/[″”“]/g, '"')
    .replace(/''/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.$/, "")
    .trim();
}

/**
 * Errors shared by every field, checked before the unit patterns.
 * @param {string} text - already normalized
 * @returns {string|null}
 */
function commonEntryError(text) {
  if (/\d,\d/.test(text)) return ERRORS.comma;
  if (/^[-−]/.test(text)) return ERRORS.notPositive;
  return null;
}

/**
 * Parses one plain-number field like "72.5". A blank field reads as
 * 0, so callers decide whether blank is allowed.
 * @param {string} rawValue
 * @returns {{ok: true, value: number}|{ok: false, error: string}}
 */
function parsePlainNumber(rawValue) {
  const text = (rawValue || "").trim();
  if (!text) return { ok: true, value: 0 };
  const commonError = commonEntryError(text);
  if (commonError) return { ok: false, error: commonError };
  if (!PLAIN_NUMBER_PATTERN.test(text)) return { ok: false, error: ERRORS.notNumber };
  return { ok: true, value: Number(text) };
}

/**
 * Parses a height from its number field(s) and toggle unit. With
 * ft/in, the main field is feet and the second field inches; either
 * may be blank (5 ft, or 70 in). With cm, the inches field is ignored.
 * @param {string} mainValue - feet (ft/in) or centimeters
 * @param {string} inchesValue - only read for ft/in
 * @param {string} unit - "ftin" | "cm" | "" (not chosen)
 * @returns {{ok: true, cm: number, unit: string}|{ok: false, error: string}}
 */
function parseHeight(mainValue, inchesValue, unit) {
  const main = parsePlainNumber(mainValue);
  if (!main.ok) return main;
  const inches = unit === "ftin" ? parsePlainNumber(inchesValue) : { ok: true, value: 0 };
  if (!inches.ok) return inches;

  const cm = unit === "ftin" ? (main.value * 12 + inches.value) * CM_PER_IN : main.value;
  if (!(main.value > 0 || inches.value > 0)) return { ok: false, error: ERRORS.notPositive };
  if (!unit) return { ok: false, error: ERRORS.heightUnit };
  return { ok: true, cm, unit };
}

/**
 * Parses a weight from its number field and toggle unit.
 * @param {string} rawValue
 * @param {string} unit - "kg" | "lb" | "" (not chosen)
 * @returns {{ok: true, kg: number, unit: string}|{ok: false, error: string}}
 */
function parseWeight(rawValue, unit) {
  const result = parsePlainNumber(rawValue);
  if (!result.ok) return result;
  if (!(result.value > 0)) return { ok: false, error: ERRORS.notPositive };
  if (!unit) return { ok: false, error: ERRORS.weightUnit };
  const kg = unit === "lb" ? result.value * KG_PER_LB : result.value;
  return { ok: true, kg, unit };
}

/**
 * Parses a BMI like "27.5" or "BMI 27.5".
 * @param {string} rawValue
 * @returns {{ok: true, bmi: number}|{ok: false, error: string}}
 */
function parseBmi(rawValue) {
  const text = normalizeEntry(rawValue);
  const commonError = commonEntryError(text);
  if (commonError) return { ok: false, error: commonError };

  const match = BMI_PATTERN.exec(text);
  if (!match) return { ok: false, error: ERRORS.bmiUnreadable };

  const bmi = Number(match[1]);
  if (!(bmi > 0)) return { ok: false, error: ERRORS.notPositive };
  return { ok: true, bmi };
}

/* ---------- Math ---------- */

function bmiFromWeightAndHeight(kg, cm) {
  const m = cm / 100;
  return kg / (m * m);
}

function weightAtBmi(bmi, cm) {
  const m = cm / 100;
  return bmi * m * m;
}

/* ---------- Plausibility ---------- */

// Values outside these still calculate; they only get a "check the
// value" note, since a very short or very heavy patient is real.
const PLAUSIBLE_RANGES = {
  cm: { min: 100, max: 250, note: "Check the height: it's outside 100–250 cm (about 3 ft 3 in to 8 ft 2 in)." },
  kg: { min: 20, max: 400, note: "Check the weight: it's outside 20–400 kg (about 44–882 lb)." },
  bmi: { min: 10, max: 80, note: "Check the BMI: it's outside 10–80." },
};

/**
 * The "check the value" note for an out-of-range value, else "".
 * @param {"cm"|"kg"|"bmi"} kind
 * @param {number|null} value
 * @returns {string}
 */
function plausibilityNote(kind, value) {
  if (value === null) return "";
  const range = PLAUSIBLE_RANGES[kind];
  return value < range.min || value > range.max ? range.note : "";
}

/** Rounds half away from zero to 1 decimal. */
function round1(value) {
  return Math.sign(value) * Math.round(Math.abs(value) * 10) / 10;
}

/**
 * WHO adult category, judged on the displayed (1-decimal) BMI so a
 * label never disagrees with the number beside it.
 * @param {number} bmi
 * @returns {string}
 */
function whoCategory(bmi) {
  const shown = round1(bmi);
  if (shown < 18.5) return "Underweight";
  if (shown < 25) return "Normal";
  if (shown < 30) return "Overweight";
  return "Obese";
}

function weightLossRows(kg, cm) {
  return [5, 10, 15, 20].map((percent) => {
    const rowKg = kg * (1 - percent / 100);
    const bmi = bmiFromWeightAndHeight(rowKg, cm);
    return { percent, kg: rowKg, bmi, category: whoCategory(bmi) };
  });
}

function categoryThresholdRows(cm) {
  return [18.5, 25, 30].map((bmi) => ({
    bmi,
    kg: weightAtBmi(bmi, cm),
    category: whoCategory(bmi),
  }));
}

/* ---------- Formatting ---------- */

function formatNumber(value) {
  return round1(value).toFixed(1);
}

function formatKg(kg) {
  return `${formatNumber(kg)} kg`;
}

function formatLb(kg) {
  return `${formatNumber(kg / KG_PER_LB)} lb`;
}

function formatWeight(kg) {
  return `${formatKg(kg)} / ${formatLb(kg)}`;
}

/**
 * Whole feet and 1-decimal inches, e.g. 177.8 -> {feet: 5, inches: "10.0"}.
 * Rounds total inches first so it never shows 12.0 in.
 */
function feetInchesParts(cm) {
  const totalInches = round1(cm / CM_PER_IN);
  const feet = Math.floor(totalInches / 12);
  return { feet, inches: round1(totalInches - feet * 12).toFixed(1) };
}

/** e.g. 177.8 -> "5 ft 10.0 in". */
function formatFeetInches(cm) {
  const { feet, inches } = feetInchesParts(cm);
  return `${feet} ft ${inches} in`;
}

function formatHeight(cm) {
  return `${formatNumber(cm)} cm / ${formatFeetInches(cm)}`;
}

function formatBmi(bmi) {
  return `${formatNumber(bmi)} (${whoCategory(bmi)})`;
}

/** A weight written back into its number field, in the given unit. */
function weightFieldValue(kg, unit) {
  return formatNumber(unit === "lb" ? kg / KG_PER_LB : kg);
}

function formatSigned(value, suffix) {
  const rounded = round1(value);
  const sign = rounded > 0 ? "+" : rounded < 0 ? MINUS_SIGN : "";
  return `${sign}${Math.abs(rounded).toFixed(1)}${suffix}`;
}

/** e.g. "−12.3 kg / −27.1 lb (−8.4%)", percent of the baseline weight. */
function formatChange(baselineKg, targetKg) {
  const diff = targetKg - baselineKg;
  return `${formatSigned(diff, " kg")} / ${formatSigned(diff / KG_PER_LB, " lb")} ` +
    `(${formatSigned((diff / baselineKg) * 100, "%")})`;
}

/**
 * Plain-text summary for the clipboard.
 * @param {{kg: number, cm: number, bmi: number}} baseline
 * @param {{mode: string, kg: number, bmi: number}|null} target
 * @returns {string}
 */
function buildResultsText(baseline, target) {
  const lines = [
    "BMI results",
    "",
    "Baseline",
    `  BMI: ${formatBmi(baseline.bmi)}`,
    `  Height: ${formatHeight(baseline.cm)}`,
    `  Weight: ${formatWeight(baseline.kg)}`,
  ];

  if (target) {
    lines.push(
      "",
      `Target (by ${target.mode === "bmi" ? "BMI" : "weight"})`,
      `  Weight: ${formatWeight(target.kg)}`,
      `  BMI: ${formatBmi(target.bmi)}`,
      `  Change: ${formatChange(baseline.kg, target.kg)}`,
    );
  }

  lines.push("", "Weight loss thresholds");
  for (const row of weightLossRows(baseline.kg, baseline.cm)) {
    lines.push(`  ${row.percent}% loss: ${formatWeight(row.kg)}, BMI ${formatBmi(row.bmi)}`);
  }

  lines.push("", "BMI category thresholds");
  for (const row of categoryThresholdRows(baseline.cm)) {
    lines.push(`  BMI ${formatBmi(row.bmi)}: ${formatWeight(row.kg)}`);
  }

  return lines.join("\n");
}
