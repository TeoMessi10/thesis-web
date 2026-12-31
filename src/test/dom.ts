import "./page-loader.mjs";
import { Window } from "happy-dom";
import { act, type ReactNode } from "react";

/* Webbläsarmiljö för tester som klickar och skriver. Importera filen före
   komponenten (komponenten med `await import`). */

const window = new Window({ url: "http://localhost:3000/" });

class VisibleObserver {
  private callback: (entries: { isIntersecting: boolean }[]) => void;
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    this.callback = callback;
  }
  observe() {
    this.callback([{ isIntersecting: true }]);
  }
  unobserve() {}
  disconnect() {}
}

for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  /* Reducerad rörelse: grafen mäter annars linjen, vilket kräver riktig rendering. */
  matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
  IntersectionObserver: VisibleObserver,
  IS_REACT_ACT_ENVIRONMENT: true,
})) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}
Object.assign(window, { matchMedia: globalThis.matchMedia });

export async function render(node: ReactNode) {
  const { createRoot } = await import("react-dom/client");
  const container = document.createElement("div");
  document.body.replaceChildren(container);
  await act(async () => createRoot(container).render(node));

  const find = <T extends Element>(selector: string, text?: string): T => {
    const match = [...container.querySelectorAll<T>(selector)].find((el) => !text || el.textContent?.includes(text));
    if (!match) throw new Error(`Hittar inte ${selector} ${text ?? ""} i: ${container.textContent}`);
    return match;
  };
  return {
    find,
    text: () => container.textContent ?? "",
    click: (selector: string, text?: string) => act(async () => find<HTMLElement>(selector, text).click()),
    /** Skriver i textrutan och skickar formuläret. */
    submit: async (value: string) => {
      const input = find<HTMLTextAreaElement>("textarea");
      await act(async () => {
        Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set?.call(input, value);
        input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
      });
      await act(async () => find<HTMLElement>("button[type=submit]").click());
    },
  };
}
