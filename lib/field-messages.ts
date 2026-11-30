// Browser-side helpers shared by FormAlert and FormValidation: field names and friendly messages.

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export const isControl = (el: unknown): el is Control =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;

/** The visible name of a field: its <label>, the Field's label, aria-label or placeholder. */
export function fieldLabel(el: Element): string {
  const clean = (t: string | null | undefined) => (t ?? "").replace(/\*/g, "").replace(/\s+/g, " ").trim();
  const id = el.getAttribute("id");
  if (id) {
    const t = clean(document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent);
    if (t) return t;
  }
  const own = clean(el.closest("label")?.querySelector(".sr-only")?.textContent) || clean(el.closest("[data-field]")?.querySelector("label")?.textContent);
  if (own) return own;
  return clean(el.getAttribute("aria-label")) || clean(el.getAttribute("placeholder"));
}

const fmtDate = (v: string, withTime: boolean) => {
  const d = new Date(withTime ? v : `${v}T00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString("en-IN", withTime ? { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" });
};

const decimals = (step: string) => (step.includes(".") ? step.split(".")[1].length : 0);

/** A short, friendly sentence for why the browser rejected a value. */
export function messageFor(el: Control): string {
  const v = el.validity;
  const name = fieldLabel(el);
  const lower = name ? name.charAt(0).toLowerCase() + name.slice(1) : "";
  const type = el instanceof HTMLInputElement ? el.type : el instanceof HTMLSelectElement ? "select" : "textarea";
  const isDate = ["date", "datetime-local", "month", "time"].includes(type);

  if (v.valueMissing) {
    if (type === "checkbox") return "Tick this box to continue";
    if (type === "radio") return "Choose one of the options";
    if (type === "select") return name ? `Choose ${lower}` : "Choose an option";
    if (type === "file") return "Choose a file to upload";
    if (isDate) return name ? `Pick ${lower}` : "Pick a date";
    return name ? `${name} is required` : "This field is required";
  }
  if (v.typeMismatch) {
    if (type === "email") return "Enter a valid email address, like name@college.edu";
    if (type === "url") return "Enter a full web address, starting with https://";
    return "This doesn't look right";
  }
  if (v.badInput) return type === "number" ? "Enter a number" : isDate ? "Enter a complete date" : "This doesn't look right";
  if (v.tooShort && el instanceof HTMLInputElement) return `Use at least ${el.minLength} characters (now ${el.value.length})`;
  if (v.tooShort && el instanceof HTMLTextAreaElement) return `Write at least ${el.minLength} characters (now ${el.value.length})`;
  if (v.tooLong && !(el instanceof HTMLSelectElement)) return `Use ${el.maxLength} characters or fewer`;
  if (el instanceof HTMLInputElement) {
    if (v.rangeUnderflow) return isDate ? `Pick ${type === "time" ? "a time" : "a date"} on or after ${type === "time" ? el.min : fmtDate(el.min, type === "datetime-local")}` : `Must be ${el.min} or more`;
    if (v.rangeOverflow) return isDate ? `Pick ${type === "time" ? "a time" : "a date"} on or before ${type === "time" ? el.max : fmtDate(el.max, type === "datetime-local")}` : `Must be ${el.max} or less`;
    if (v.stepMismatch) {
      const step = el.step || "1";
      if (step === "1") return "Enter a whole number";
      const d = decimals(step);
      return d ? `Use up to ${d} decimal place${d > 1 ? "s" : ""}` : `Use steps of ${step}`;
    }
    if (v.patternMismatch) return el.title || "Use the format shown";
  }
  return el.validationMessage || "Please check this field";
}

/** Scroll a field into the middle of the screen (or its scrolling panel) and put the cursor in it. */
export function focusField(el: HTMLElement) {
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}
