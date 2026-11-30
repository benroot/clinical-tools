/* -------------------------------------------------------------
   Mean Arterial Pressure — Alpine component
   MAP = (2 × diastolic + systolic) / 3, i.e. 2/3 diastolic plus
   1/3 systolic. Units are mmHg throughout.
   ------------------------------------------------------------- */

// A whole or decimal number, e.g. "120" or "72.5".
const PRESSURE_PATTERN = /^\d+(?:\.\d+)?$/;

/**
 * Parses one pressure field in mmHg. Returns null unless it's a
 * plain number greater than 0.
 * @param {string} rawValue
 * @returns {number|null}
 */
function parsePressure(rawValue) {
  const text = (rawValue || "").trim();
  if (!PRESSURE_PATTERN.test(text)) return null;

  const value = Number(text);
  return value > 0 ? value : null;
}

/**
 * Alpine component for the MAP calculator page.
 * Exposed on window so the inline x-data="mapCalculator()" call
 * in index.html can find it.
 */
function mapCalculator() {
  return {
    systolicInput: "",
    diastolicInput: "",
    systolicError: "",
    diastolicError: "",
    systolic: "",
    diastolic: "",
    mapDisplay: "",
    note: "",

    get hasResult() {
      return this.mapDisplay !== "";
    },

    calculate() {
      this.systolicError = "";
      this.diastolicError = "";
      this.systolic = "";
      this.diastolic = "";
      this.mapDisplay = "";
      this.note = "";

      // An empty field isn't an error, just nothing to calculate yet.
      const systolic = parsePressure(this.systolicInput);
      if (this.systolicInput.trim() && systolic === null) {
        this.systolicError = "Enter systolic pressure as a number greater than 0, like 120.";
      }
      const diastolic = parsePressure(this.diastolicInput);
      if (this.diastolicInput.trim() && diastolic === null) {
        this.diastolicError = "Enter diastolic pressure as a number greater than 0, like 60.";
      }
      if (systolic === null || diastolic === null) return;

      const map = (2 * diastolic + systolic) / 3;

      this.systolic = String(systolic);
      this.diastolic = String(diastolic);
      this.mapDisplay = `${Math.round(map)} mmHg`;
      if (diastolic > systolic) {
        this.note = "Diastolic is higher than systolic — check that the values weren't entered in reverse.";
      }
    },
  };
}
