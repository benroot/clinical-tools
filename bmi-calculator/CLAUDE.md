# bmi-calculator — app spec

Calculates BMI from any two of weight, height and BMI, then lets the user
try a target ("what if") next to weight loss and BMI category thresholds.
See root [`CLAUDE.md`](../CLAUDE.md) for repo-wide structure and working
principles; this file tracks the spec for this app specifically and should
evolve as the app does. Built from the "BMI Calculator: Build Brief (v6)".

## Files

- `bmi.js` — pure parsing, math and formatting (no DOM, no Alpine). Load
  before `app.js`.
- `app.js` — the Alpine component (UI state, focus, announcements only).

## Screen order (single column)

1. Baseline
2. Target
3. Weight loss thresholds
4. BMI category thresholds
5. Copy results / Start over

Sections 2–4 are visible but disabled, with text saying why, until the
baseline is calculated. No local storage, no accounts. Audience is mostly
adults.

## 1. Baseline

- Fields: Height, Weight, BMI (in that order), each with a visible label. Fill any two and
  press Calculate (Enter submits).
- Fewer than two filled: "Fill in any two of height, weight and BMI."
  All three filled: "Leave one field empty and I'll calculate it. Or use
  Start over."
- On success the empty field shows the computed value. A calculated
  weight or height uses the same unit system as the measurement entered:
  ft/in → lb, cm → kg; lb → ft/in, kg → cm.
- After the first Calculate, **weight and height always stay editable**
  and **BMI is locked** (read-only, with a visible note), even if BMI was
  one of the original inputs. Every later Calculate recalculates BMI from
  the current weight and height (a missing one gives "Fill in height and
  weight."). Results update on Calculate, not live.
- **Start over** sits next to Calculate (and again beside Copy results);
  it's the only way to unlock BMI.
- The target stores only the user's goal; its derived value follows any
  baseline recalculation (`resolvedTarget` in `app.js`).
- Focus moves to the "Baseline results" heading and a polite live region
  announces the result, on every Calculate.

### Units

Same entry pattern as `pediatric-dosing/`: plain number fields
(`inputmode="decimal"`, so phones show a decimal keypad) with a toggle of
unit buttons to the right, wrapping above the field when the row is too
narrow (`flex-wrap-reverse`).

- **Height**: `[ft/in | cm]`. **Weight** and **goal weight**: `[lb | kg]`.
  The first button is preselected on load and after Start over (ft/in,
  lb). A calculated weight or height still switches to the matching
  unit system (see above).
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

Not supported: stone, comma decimals. No plausibility limits.

### Math

- Full precision internally; rounded to 1 decimal for display only (meters
  written back into the height field use 2).
- BMI = kg / m². Weight at a BMI = BMI × m². Height from weight + BMI =
  √(kg / BMI).
- Weight always displays in kg and lb, height in cm and ft/in.
- WHO labels follow the **displayed** BMI: under 18.5 Underweight, 18.5–24.9
  Normal, 25.0–29.9 Overweight, 30.0+ Obese (24.96 shows as 25.0,
  Overweight).

## 2. Target

- Weight / BMI mode toggle; switching modes clears the target.
- Weight mode: goal weight (unit required, own `[kg | lb]` toggle) → BMI
  and WHO label. The goal unit defaults to the baseline weight's unit
  (set on each baseline Calculate while the goal field is empty, and on
  mode switch); the user can still pick the other unit.
- BMI mode: goal BMI → weight in kg and lb, and WHO label.
- Both show change from baseline, e.g. "−12.3 kg / −27.1 lb (−8.4%)"
  (percent of baseline weight, explicit sign).
- Own Calculate button; can be recalculated freely.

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
