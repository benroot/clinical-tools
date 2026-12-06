# bmi-calculator — app spec

Calculates BMI live from height and weight (or weight from height and
BMI), then lets the user try a target ("what if") next to weight loss and
BMI category thresholds.
See root [`CLAUDE.md`](../CLAUDE.md) for repo-wide structure and working
principles; this file tracks the spec for this app specifically and should
evolve as the app does. Built from the "BMI Calculator: Build Brief (v6)".

## Files

- `bmi.js` — pure parsing, math and formatting (no DOM, no Alpine). Load
  before `app.js`.
- `app.js` — the Alpine component (UI state, live recalculation,
  announcements).
- `style.css` — app-level styles (the calculated-field tint).

## Screen order (single column)

1. Baseline
2. Target
3. Weight loss thresholds
4. BMI category thresholds
5. Copy results / Start over

Sections 2–4 are visible but disabled, with text saying why, until the
baseline has height, weight and BMI. Copy results is disabled until then. No local storage, no accounts. Audience is mostly
adults.

## 1. Baseline

- Fields: Height, Weight, BMI (in that order), each with a visible label.
  Intro: "Enter height and weight to get BMI, or height and BMI to get
  weight."
- **Calculates live; there is no Calculate button** (baseline or target).
  - **Height is never calculated**; it is always an input.
  - Editing height or weight recalculates BMI. Editing BMI recalculates
    weight from the current height. Editing height when only a typed BMI
    is known (no weight) calculates weight instead.
  - BMI edited with no height: "Enter height first." under BMI.
  - Clearing (or invalidating) height or weight clears BMI. Clearing BMI
    leaves weight alone.
- **When it recalculates:** only on user events: input debounced 400 ms
  (so "1" of "170" doesn't produce a result) and blur. Never when code
  fills a field, and `committed` in `app.js` makes a blur with
  unchanged text a no-op, so a rounded value is never read back in
  (no rounding loops). Unrounded `cm`, `kg` and `bmi` are kept
  internally; fields show BMI and weight to 1 decimal.
- **Calculated field:** whichever field the app last filled (BMI, or
  weight after a BMI edit) gets a subtle tint (`.is-calculated` in
  `style.css`) plus a "Calculated from …" note. It stays editable: no
  `disabled` or `readonly`. Each recalculation is announced in a
  polite live region ("BMI 25.8, Overweight.").
- **Plausibility:** height 100–250 cm, weight 20–400 kg, BMI 10–80.
  Outside these it **still calculates**, with a plain "Check the …" note
  under the field (user's call: an unusual patient is real; see
  `PLAUSIBLE_RANGES` in `bmi.js`).
- Results, the target and both threshold tables update live as the
  baseline changes. The target stores only the user's goal; its derived
  value follows the baseline (`resolvedTarget` in `app.js`).
- **Start over** sits below the baseline fields and again beside Copy
  results.

### Units

Same entry pattern as `pediatric-dosing/`: plain number fields
(`inputmode="decimal"`, so phones show a decimal keypad) with a toggle of
unit buttons **before** the field (so revealing the inches box never moves
the buttons); the field wraps below when the row is too narrow.

- **Height**: `[ft/in | cm]`. **Weight** and **goal weight**: `[lb | kg]`.
  The first button is preselected on load and after Start over (ft/in,
  lb).
- **Toggling a unit converts the displayed value** from the unrounded
  one (180 lb → 81.6 kg; 5 ft 10 in → 177.8 cm) and keeps BMI. A goal
  weight not yet entered follows the weight unit.
- Because a unit is always picked, the "Choose kg or lb." / "Choose ft/in
  or cm." note and error are a fallback only; they show if a field ever
  has a number but no unit.
- Picking ft/in turns the height field into feet and shows a second
  inches field beside it (`5` ft `10` in). Either may be blank (`5` ft,
  or `70` in). The cm unit uses the one field. Plain inches and meters
  were dropped as units.
- While lb is picked, the converted weight shows under the field
  (`= 81.6 kg`); while ft/in is picked, the converted height does
  (`= 177.8 cm`).
- BMI needs no unit; `27.5` and `BMI 27.5` both work.

### Parsing (`parseHeight`, `parseWeight`, `parseBmi`)

Weight and height fields take a plain number only, period decimals.

| Field  | Input | Result |
|--------|-------|--------|
| Height | `5` ft `10` in | 177.8 cm |
| Height | `5` ft, inches blank | 152.4 cm |
| Height | feet blank, `70` in | 177.8 cm |
| Height | `178` cm | 178.0 cm |
| Height | `178`, no unit | "Choose ft/in or cm" |
| Weight | `180` lb | 81.6 kg |
| Weight | `180`, no unit | "Choose kg or lb" |
| Any    | `1,5` | "Use a period for decimals" |
| Any    | `0`, `-5` | "Enter a number greater than 0" |
| Any    | `abc`, `180 lb` | "Enter a number, like 72.5" |

Not supported: stone, comma decimals. Plausibility ranges only add a
note (see Baseline).

### Math

- Full precision internally; rounded to 1 decimal for display only.
- BMI = kg / m². Weight at a BMI = BMI × m². (Height is never solved
  for.)
- Weight always displays in kg and lb, height in cm and ft/in.
- WHO labels follow the **displayed** BMI: under 18.5 Underweight, 18.5–24.9
  Normal, 25.0–29.9 Overweight, 30.0+ Obese (24.96 shows as 25.0,
  Overweight).

## 2. Target

- Weight / BMI mode toggle; switching modes clears the target.
- Weight mode: goal weight (own `[lb | kg]` toggle) → BMI and WHO label.
  The goal unit follows the baseline weight's unit while the goal field
  is empty, and resets to it on mode switch; the user can still pick the
  other unit, which converts the goal value.
- BMI mode: goal BMI → weight in kg and lb, and WHO label.
- Both show change from baseline, e.g. "−12.3 kg / −27.1 lb (−8.4%)"
  (percent of baseline weight, explicit sign).
- Live: the target result updates as the goal is typed (same 400 ms
  debounce / blur) and whenever the baseline changes.

## 3. Weight loss thresholds

Rows at 5/10/15/20% below baseline weight. Columns: Loss %, Weight (kg),
Weight (lb), BMI, WHO label.

## 4. BMI category thresholds

Rows at BMI 18.5, 25, 30 (always all three). Columns: BMI, Weight (kg),
Weight (lb), WHO label. Kept separate from table 3.

## 5. Copy results and Start over

- Copy results (experimental): plain text from `buildResultsText()` —
  baseline, target if set, both tables. "Copied" announced politely.
- Start over clears everything and focuses the height field.

## Accessibility

- Visible labels; errors as text tied to their field via
  `aria-describedby` / `aria-invalid`; WHO label as text beside every BMI.
- Unit toggles are labelled radio groups ("Weight unit", "Height unit",
  "Goal weight unit"). With ft/in, the two height fields are labelled
  "Height, feet" and "Height, inches"; the visible ft/in suffixes are
  `aria-hidden`.
- Real tables with headers, kept as tables on narrow screens (scroll inside
  `.table-responsive` rather than reflowing).
- Touch targets ≥ 44px (from `shared/style.css`). Works at 320px and 200%
  zoom. No sticky result summary.

## Testing

No saved test suite. Parsing and math were checked against the table above
by evaluating `bmi.js` in Node.

## Possible follow-ups

- `pediatric-dosing/` uses the same number-field + `[kg | lb]` toggle
  markup, with its own small `parseWeight`. If a third app needs weight
  entry, consider moving the parsing into `shared/`.
