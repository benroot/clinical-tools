/* -------------------------------------------------------------
   Pediatric Tylenol — Alpine component
   Iteration 2: weight-based acetaminophen calculator. Iteration 1's
   guidelines and dosing table (in index.html) are static reference
   content and don't need this component.
   See CLAUDE.md in this folder for the full spec and iteration plan.
   ------------------------------------------------------------- */

const ACETAMINOPHEN_MG_PER_ML = 160 / 5; // 160 mg/5 mL suspension
const ACETAMINOPHEN_CONCENTRATION_LABEL = "160 mg/5 mL";
const KG_PER_LB = 0.45359237;

// A plain positive decimal number; the unit comes from the kg | lb
// toggle, which has no default so a pound weight can never be
// silently read as kilograms (or vice versa).
const WEIGHT_PATTERN = /^\d*\.?\d+$/;

/**
 * Parses a weight field like "7.5" into a positive number, or null.
 * @param {string} rawValue
 * @returns {number|null}
 */
function parseWeight(rawValue) {
  const text = (rawValue || "").trim();
  if (!WEIGHT_PATTERN.test(text)) return null;
  const value = Number(text);
  return value > 0 ? value : null;
}

/**
 * Alpine component for the Pediatric Tylenol page.
 * Exposed on window so the inline x-data="pediatricDosing()" call in
 * index.html can find it.
 */
function pediatricDosing() {
  return {
    weightInput: "",
    weightUnit: "", // "kg" | "lb"; deliberately unselected at start
    dosePerKg: 15,
    errorMessage: "",
    unitPrompt: "",
    weightKgDisplay: "",
    doseMlDisplay: "",
    doseMgDisplay: "",

    get hasResult() {
      return this.doseMlDisplay !== "" && this.errorMessage === "";
    },

    calculate() {
      this.errorMessage = "";
      this.unitPrompt = "";
      this.weightKgDisplay = "";
      this.doseMlDisplay = "";
      this.doseMgDisplay = "";

      if (!this.weightInput.trim()) return;

      const weight = parseWeight(this.weightInput);
      if (weight === null) {
        this.errorMessage = "Enter the weight as a number, e.g. 7.5.";
        return;
      }

      if (!this.weightUnit) {
        this.unitPrompt = "Choose kg or lb to calculate the dose.";
        return;
      }

      const weightKg = this.weightUnit === "lb" ? weight * KG_PER_LB : weight;
      if (this.weightUnit === "lb") {
        this.weightKgDisplay = `= ${weightKg.toFixed(2)} kg`;
      }

      const doseMg = weightKg * this.dosePerKg;
      this.doseMlDisplay =
        `${(doseMg / ACETAMINOPHEN_MG_PER_ML).toFixed(1)} mL of ${ACETAMINOPHEN_CONCENTRATION_LABEL}`;
      this.doseMgDisplay = `${Math.round(doseMg)} mg`;
    },
  };
}
