/* -------------------------------------------------------------
   BMI — Alpine component
   Relies on bmi.js (pure parsing, math and formatting) being
   loaded first. See CLAUDE.md in this folder for the spec.

   Calculates live, with no Calculate button:
   - Height is always an input, never calculated.
   - Editing height or weight recalculates BMI.
   - Editing BMI recalculates weight from the current height.
   Recalculation runs only from user events (debounced input, blur,
   unit toggles), never when code fills a field, so a rounded
   display value is never read back in and recalculated.
   ------------------------------------------------------------- */

// Units preselected on load and after Start over (US clinical habit).
const DEFAULT_WEIGHT_UNIT = "lb";
const DEFAULT_HEIGHT_UNIT = "ftin";

const CALCULATED_NOTES = {
  bmi: "Calculated from height and weight.",
  weight: "Calculated from height and BMI.",
};

/** "= 81.6 kg" while lb is picked and the weight is known; else "". */
function convertedKgText(kg, unit) {
  return unit === "lb" && kg !== null ? `= ${formatKg(kg)}` : "";
}

/**
 * Alpine component for the BMI page.
 * Exposed on window so the inline x-data="bmiCalculator()" call
 * in index.html can find it.
 */
function bmiCalculator() {
  return {
    heightInput: "", // feet with ft/in, centimeters with cm
    heightInchesInput: "", // only shown and read with ft/in
    heightUnit: DEFAULT_HEIGHT_UNIT,
    heightError: "",
    weightInput: "",
    weightUnit: DEFAULT_WEIGHT_UNIT,
    weightError: "",
    bmiInput: "",
    bmiError: "",
    bmiNeedsHeight: false,

    // Unrounded values behind the fields (null = not known).
    cm: null,
    kg: null,
    bmi: null,
    // Which field the app last filled in: "bmi", "weight" or "".
    calculated: "",
    // Each field's text as last processed, so a blur (or a debounce
    // firing after blur) with nothing changed does nothing. Set in
    // init() so tabbing through an empty field is a no-op too.
    committed: {},

    targetMode: "weight",
    targetInput: "",
    targetUnit: DEFAULT_WEIGHT_UNIT,
    targetError: "",
    target: null,

    status: "",
    copyStatus: "",

    init() {
      this.resetCommitted();
    },

    resetCommitted() {
      this.committed = {
        height: this.heightKey(),
        weight: this.weightKey(),
        bmi: this.bmiInput.trim(),
        target: this.targetKey(),
      };
    },

    get baseline() {
      if (this.cm === null || this.kg === null || this.bmi === null) return null;
      return { cm: this.cm, kg: this.kg, bmi: this.bmi };
    },

    get hasHeight() {
      return this.heightInput.trim() !== "" ||
        (this.heightUnit === "ftin" && this.heightInchesInput.trim() !== "");
    },

    /* ---------- Notes under the fields ---------- */

    get heightNote() {
      return this.heightUnit === "ftin" && this.cm !== null ? `= ${formatNumber(this.cm)} cm` : "";
    },

    get heightWarning() {
      return plausibilityNote("cm", this.cm);
    },

    get weightNote() {
      if (this.calculated === "weight") return CALCULATED_NOTES.weight;
      return convertedKgText(this.kg, this.weightUnit);
    },

    get weightWarning() {
      return plausibilityNote("kg", this.kg);
    },

    get bmiNote() {
      if (this.bmiNeedsHeight) return "Enter height first.";
      return this.calculated === "bmi" ? CALCULATED_NOTES.bmi : "";
    },

    get bmiWarning() {
      return plausibilityNote("bmi", this.bmi);
    },

    get targetNote() {
      const kg = this.target && this.target.mode === "weight" ? this.target.kg : null;
      return convertedKgText(kg, this.targetUnit);
    },

    /* ---------- Results ---------- */

    get baselineWeight() {
      return formatWeight(this.baseline.kg);
    },

    get baselineHeight() {
      return formatHeight(this.baseline.cm);
    },

    get baselineBmi() {
      return formatNumber(this.baseline.bmi);
    },

    get baselineCategory() {
      return whoCategory(this.baseline.bmi);
    },

    /**
     * The target holds only the goal the user entered; the other
     * value is derived from the current baseline height, so it
     * follows every baseline change.
     * @returns {{mode: string, kg: number, bmi: number}|null}
     */
    get resolvedTarget() {
      if (!this.baseline || !this.target) return null;
      const { mode, kg, bmi } = this.target;
      return mode === "bmi"
        ? { mode, bmi, kg: weightAtBmi(bmi, this.baseline.cm) }
        : { mode, kg, bmi: bmiFromWeightAndHeight(kg, this.baseline.cm) };
    },

    get targetWeight() {
      return formatWeight(this.resolvedTarget.kg);
    },

    get targetBmi() {
      return formatNumber(this.resolvedTarget.bmi);
    },

    get targetCategory() {
      return whoCategory(this.resolvedTarget.bmi);
    },

    get targetChange() {
      return formatChange(this.baseline.kg, this.resolvedTarget.kg);
    },

    get lossRows() {
      if (!this.baseline) return [];
      return weightLossRows(this.baseline.kg, this.baseline.cm).map((row) => ({
        percent: `${row.percent}%`,
        kg: formatNumber(row.kg),
        lb: formatNumber(row.kg / KG_PER_LB),
        bmi: formatNumber(row.bmi),
        category: row.category,
      }));
    },

    get categoryRows() {
      if (!this.baseline) return [];
      return categoryThresholdRows(this.baseline.cm).map((row) => ({
        bmi: formatNumber(row.bmi),
        kg: formatNumber(row.kg),
        lb: formatNumber(row.kg / KG_PER_LB),
        category: row.category,
      }));
    },

    /* ---------- Field keys (text as the user left it) ---------- */

    heightKey() {
      const inches = this.heightUnit === "ftin" ? this.heightInchesInput.trim() : "";
      return `${this.heightUnit}|${this.heightInput.trim()}|${inches}`;
    },

    weightKey() {
      return `${this.weightUnit}|${this.weightInput.trim()}`;
    },

    targetKey() {
      return `${this.targetMode}|${this.targetUnit}|${this.targetInput.trim()}`;
    },

    /* ---------- Writing calculated values (never recalculates) ---------- */

    /**
     * Sets a polite live-region message, clearing it first so the
     * same message (e.g. "Copied" twice) is announced again.
     */
    announce(property, message) {
      this[property] = "";
      setTimeout(() => {
        this[property] = message;
      }, 100);
    },

    setCalculatedBmi(bmi) {
      this.bmi = bmi;
      this.bmiInput = formatNumber(bmi);
      this.committed.bmi = this.bmiInput;
      this.bmiError = "";
      this.bmiNeedsHeight = false;
      this.calculated = "bmi";
      this.announce("status", `BMI ${this.baselineBmi}, ${this.baselineCategory}.`);
    },

    setCalculatedWeight(kg) {
      this.kg = kg;
      this.weightInput = weightFieldValue(kg, this.weightUnit);
      this.committed.weight = this.weightKey();
      this.weightError = "";
      this.calculated = "weight";
      this.announce("status", `Weight ${this.weightInput} ${this.weightUnit}.`);
    },

    clearBmi() {
      this.bmi = null;
      this.bmiInput = "";
      this.committed.bmi = "";
      this.bmiError = "";
      this.calculated = "";
    },

    /** Height is known: get BMI from weight, or else weight from a typed BMI. */
    recalculateFromHeight() {
      this.bmiNeedsHeight = false;
      if (this.kg !== null) {
        this.setCalculatedBmi(bmiFromWeightAndHeight(this.kg, this.cm));
      } else if (this.bmi !== null) {
        this.setCalculatedWeight(weightAtBmi(this.bmi, this.cm));
      }
    },

    /* ---------- User edits ---------- */

    commitHeight() {
      const key = this.heightKey();
      if (key === this.committed.height) return;
      this.committed.height = key;
      this.heightError = "";

      if (!this.hasHeight) {
        this.cm = null;
        this.clearBmi();
        return;
      }
      const result = parseHeight(this.heightInput, this.heightInchesInput, this.heightUnit);
      if (!result.ok) {
        this.heightError = result.error;
        this.cm = null;
        this.clearBmi();
        return;
      }
      this.cm = result.cm;
      this.recalculateFromHeight();
    },

    commitWeight() {
      const key = this.weightKey();
      if (key === this.committed.weight) return;
      this.committed.weight = key;
      this.weightError = "";
      this.calculated = ""; // weight is now typed; BMI is re-marked below if recalculated

      if (!this.weightInput.trim()) {
        this.kg = null;
        this.clearBmi();
        return;
      }
      const result = parseWeight(this.weightInput, this.weightUnit);
      if (!result.ok) {
        this.weightError = result.error;
        this.kg = null;
        this.clearBmi();
        return;
      }
      this.kg = result.kg;
      if (this.cm !== null) this.setCalculatedBmi(bmiFromWeightAndHeight(this.kg, this.cm));
    },

    commitBmi() {
      const key = this.bmiInput.trim();
      if (key === this.committed.bmi) return;
      this.committed.bmi = key;
      this.bmiError = "";
      this.bmiNeedsHeight = false;
      this.calculated = ""; // BMI is now typed; weight is re-marked below if recalculated

      // Clearing BMI leaves weight alone.
      if (!key) {
        this.bmi = null;
        return;
      }
      const result = parseBmi(this.bmiInput);
      if (!result.ok) {
        this.bmiError = result.error;
        this.bmi = null;
        return;
      }
      this.bmi = result.bmi;
      if (this.cm === null) {
        this.bmiNeedsHeight = true;
        return;
      }
      this.setCalculatedWeight(weightAtBmi(this.bmi, this.cm));
    },

    /**
     * Unit toggles convert what's displayed (from the unrounded value)
     * rather than reinterpreting the typed number in the new unit.
     */
    changeHeightUnit() {
      if (this.cm === null) {
        this.commitHeight(); // nothing known yet: read the text in the new unit
        return;
      }
      if (this.heightUnit === "ftin") {
        const { feet, inches } = feetInchesParts(this.cm);
        this.heightInput = String(feet);
        this.heightInchesInput = inches;
      } else {
        this.heightInput = formatNumber(this.cm);
        this.heightInchesInput = "";
      }
      this.committed.height = this.heightKey();
      this.heightError = "";
      this.recalculateFromHeight();
    },

    changeWeightUnit() {
      // A goal weight not yet started follows the baseline's unit.
      if (!this.targetInput.trim()) {
        this.targetUnit = this.weightUnit;
        this.committed.target = this.targetKey();
      }
      if (this.kg === null) {
        this.commitWeight();
        return;
      }
      this.weightInput = weightFieldValue(this.kg, this.weightUnit);
      this.committed.weight = this.weightKey();
      this.weightError = "";
    },

    /* ---------- Target ---------- */

    commitTarget() {
      const key = this.targetKey();
      if (key === this.committed.target) return;
      this.committed.target = key;
      this.targetError = "";

      if (!this.targetInput.trim()) {
        this.target = null;
        return;
      }
      const result = this.targetMode === "bmi"
        ? parseBmi(this.targetInput)
        : parseWeight(this.targetInput, this.targetUnit);
      if (!result.ok) {
        this.targetError = result.error;
        this.target = null;
        return;
      }
      this.target = this.targetMode === "bmi"
        ? { mode: "bmi", bmi: result.bmi }
        : { mode: "weight", kg: result.kg };
      if (this.resolvedTarget) {
        this.announce(
          "status",
          `Target: ${this.targetWeight}, BMI ${this.targetBmi}, ` +
            `${this.targetCategory}. Change ${this.targetChange}.`,
        );
      }
    },

    changeTargetUnit() {
      if (!this.target || this.target.mode !== "weight") {
        this.commitTarget();
        return;
      }
      this.targetInput = weightFieldValue(this.target.kg, this.targetUnit);
      this.committed.target = this.targetKey();
      this.targetError = "";
    },

    /**
     * Switching between weight and BMI targets starts the target
     * fresh, with the goal weight unit back on the baseline's unit.
     */
    changeTargetMode() {
      this.targetInput = "";
      this.targetUnit = this.weightUnit;
      this.targetError = "";
      this.target = null;
      this.committed.target = this.targetKey();
    },

    /* ---------- Copy / Start over ---------- */

    async copyResults() {
      if (!this.baseline) return;
      try {
        await navigator.clipboard.writeText(buildResultsText(this.baseline, this.resolvedTarget));
        this.announce("copyStatus", "Copied");
      } catch {
        this.announce("copyStatus", "Couldn't copy. Your browser blocked clipboard access.");
      }
    },

    startOver() {
      Object.assign(this, {
        heightInput: "",
        heightInchesInput: "",
        heightUnit: DEFAULT_HEIGHT_UNIT,
        heightError: "",
        weightInput: "",
        weightUnit: DEFAULT_WEIGHT_UNIT,
        weightError: "",
        bmiInput: "",
        bmiError: "",
        bmiNeedsHeight: false,
        cm: null,
        kg: null,
        bmi: null,
        calculated: "",
        targetMode: "weight",
        targetInput: "",
        targetUnit: DEFAULT_WEIGHT_UNIT,
        targetError: "",
        target: null,
        status: "",
        copyStatus: "",
      });
      this.resetCommitted();
      this.$nextTick(() => this.$refs.heightInput.focus());
    },
  };
}
