import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/* Node kan varken läsa TSX, "@/"-sökvägar eller importer utan filändelse.
   Krokarna här lägger till det, så att en sida kan renderas i `node --test`
   utan extra beroenden. Importera filen före sidan (sidan med `await import`).
   Filen är .mjs eftersom @types/node 20 saknar registerHooks. */

const SRC = new URL("../", import.meta.url).href;

/* Inloggningen läser cookies via Next och fungerar bara i en riktig förfrågan. */
const STUBS = {
  "@/lib/supabase/server":
    "const user = { id: 'test' }; export const requireUser = async () => user; export const getCurrentUser = async () => user;",
};

function findSource(url) {
  return [url, `${url}.ts`, `${url}.tsx`].find((u) => /\.tsx?$/.test(u) && existsSync(fileURLToPath(u)));
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in STUBS) {
      return { url: `data:text/javascript,${encodeURIComponent(STUBS[specifier])}`, shortCircuit: true };
    }
    const fromSrc = context.parentURL?.startsWith(SRC);
    if (fromSrc && /^(@\/|\.)/.test(specifier)) {
      const url = specifier.startsWith("@/")
        ? new URL(specifier.slice(2), SRC).href
        : new URL(specifier, context.parentURL).href;
      const source = findSource(url);
      if (source) return { url: source, shortCircuit: true };
    }
    if (fromSrc && /^next\/[a-z]+$/.test(specifier)) return nextResolve(`${specifier}.js`, context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith(SRC) || !/\.tsx?$/.test(url)) return nextLoad(url, context);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      fileName: fileURLToPath(url),
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
