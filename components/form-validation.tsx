"use client";

import { useEffect } from "react";
import { focusField, isControl, messageFor } from "@/lib/field-messages";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const FLAG = "data-client-invalid";
const OWN_ARIA = "data-client-aria";

/**
 * Replaces the browser's own grey pop-up ("Please fill out this field") on every form in every portal.
 * When a form is sent with a missing or wrong value, the field turns red and a friendly message
 * appears under it (in the Field's message line, or as a small red bubble for fields outside a Field).
 * The message updates while typing and disappears as soon as the value is fine.
 */
export function FormValidation() {
  useEffect(() => {
    const bubbles = new Map<Control, HTMLDivElement>();
    const focusQueued = new WeakSet<HTMLFormElement>();
    // While a bubble is showing, keep it under its field and drop it if the field leaves the page
    let timer: number | undefined;
    const watch = () => {
      if (timer === undefined && bubbles.size) timer = window.setInterval(() => reposition(), 500);
      if (timer !== undefined && !bubbles.size) {
        window.clearInterval(timer);
        timer = undefined;
      }
    };

    const place = (el: Control, bubble: HTMLDivElement) => {
      const r = el.getBoundingClientRect();
      const hiddenNow = r.width === 0 && r.height === 0;
      bubble.style.display = hiddenNow ? "none" : "";
      bubble.style.top = `${r.bottom + 8}px`;
      bubble.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - bubble.offsetWidth - 8))}px`;
    };

    const show = (el: Control, text: string) => {
      el.setAttribute(FLAG, "");
      if (el.getAttribute("aria-invalid") !== "true") {
        el.setAttribute("aria-invalid", "true");
        el.setAttribute(OWN_ARIA, "");
      }
      const slot = el.closest("[data-field]")?.querySelector<HTMLElement>("[data-native-error]");
      if (slot) {
        const span = slot.querySelector<HTMLElement>("[data-native-error-text]");
        if (span) span.textContent = text;
        slot.hidden = false;
        slot.closest("[data-field]")?.setAttribute("data-native-invalid", "true");
        return;
      }
      // Field without a message line: a small bubble under it
      let bubble = bubbles.get(el);
      if (!bubble) {
        bubble = document.createElement("div");
        bubble.className = "native-error-bubble";
        bubble.setAttribute("role", "alert");
        document.body.appendChild(bubble);
        bubbles.set(el, bubble);
        watch();
      }
      bubble.textContent = text;
      place(el, bubble);
    };

    const clear = (el: Control) => {
      if (!el.hasAttribute(FLAG)) return;
      el.removeAttribute(FLAG);
      if (el.hasAttribute(OWN_ARIA)) {
        el.removeAttribute("aria-invalid");
        el.removeAttribute(OWN_ARIA);
      }
      const field = el.closest("[data-field]");
      const slot = field?.querySelector<HTMLElement>("[data-native-error]");
      if (slot) slot.hidden = true;
      field?.removeAttribute("data-native-invalid");
      bubbles.get(el)?.remove();
      bubbles.delete(el);
      watch();
    };

    const onInvalid = (e: Event) => {
      const el = e.target;
      if (!isControl(el)) return;
      e.preventDefault(); // no grey browser bubble
      show(el, messageFor(el));
      // After all fields of this submit have reported, take the person to the first one
      const form = el.form;
      if (form && !focusQueued.has(form)) {
        focusQueued.add(form);
        requestAnimationFrame(() => {
          focusQueued.delete(form);
          const first = form.querySelector<HTMLElement>(`[${FLAG}]`);
          if (first) focusField(first);
        });
      }
    };

    const onEdit = (e: Event) => {
      const el = e.target;
      if (!isControl(el) || !el.hasAttribute(FLAG)) return;
      if (el.validity.valid) clear(el);
      else show(el, messageFor(el));
    };

    // A whole radio group becomes valid when one option is picked
    const onChange = (e: Event) => {
      const el = e.target;
      if (el instanceof HTMLInputElement && el.type === "radio" && el.form && el.name) {
        el.form.querySelectorAll<HTMLInputElement>(`input[type=radio][name="${CSS.escape(el.name)}"]`).forEach((r) => r.validity.valid && clear(r));
      }
      onEdit(e);
    };

    const onReset = (e: Event) => {
      const form = e.target as HTMLFormElement;
      form.querySelectorAll<Control>(`[${FLAG}]`).forEach(clear);
    };

    function reposition() {
      bubbles.forEach((b, el) => {
        if (el.isConnected && el.hasAttribute(FLAG)) place(el, b);
        else {
          b.remove();
          bubbles.delete(el);
        }
      });
      watch();
    }

    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onEdit, true);
    document.addEventListener("change", onChange, true);
    document.addEventListener("reset", onReset, true);
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("change", onChange, true);
      document.removeEventListener("reset", onReset, true);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
      bubbles.forEach((b) => b.remove());
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  return null;
}
