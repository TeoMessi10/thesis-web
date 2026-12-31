import { render } from "../test/dom.ts";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createElement } from "react";

const { default: AskBox } = await import("./AskBox.tsx");

const VOLVO = { ticker: "VOLV-B", name: "Volvo AB" };
const ANSWER = { answer: "Marginalen var 11,8 % [s. 4].", sources: [{ page_number: 4, similarity: 0.9 }] };

/** Bolagssidans frågeruta. `asked` samlar anropen till API:t som "TICKER: fråga". */
async function companyPage(t: TestContext, reply: () => Response = () => Response.json(ANSWER), initialQuestion?: string) {
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    asked.push(`${url.match(/companies\/([^/]+)\/ask$/)?.[1]}: ${JSON.parse(String(init.body)).question}`);
    return reply();
  });
  const page = await render(createElement(AskBox, { company: VOLVO, initialQuestion }));
  return { ...page, asked };
}

test("en fråga om ett annat bolag varnar i stället för att besvaras om sidans bolag", async (t) => {
  const { submit, text, find, asked } = await companyPage(t);
  await submit("Hur gick Ericsson?");
  assert.deepEqual(asked, []);
  assert.match(text(), /Frågan nämner ett annat bolag.*rapporten från Volvo AB/);
  assert.equal(find("a", "Ericsson").getAttribute("href"), "/ERIC-B?q=Hur+gick+Ericsson%3F");
});

test("samma varning visas när frågan kommer från ?q= i URL:en", async (t) => {
  const { text, asked } = await companyPage(t, undefined, "Hur gick Ericsson?");
  assert.deepEqual(asked, []);
  assert.match(text(), /Frågan nämner ett annat bolag/);
});

test("frågan kan ändå ställas om sidans bolag", async (t) => {
  const { submit, click, text, asked } = await companyPage(t);
  await submit("Hur gick Ericsson?");
  await click("section button", "Volvo AB");
  assert.deepEqual(asked, ["VOLV-B: Hur gick Ericsson?"]);
  assert.doesNotMatch(text(), /Frågan nämner ett annat bolag/);
});

test("bara ett annat bolagsnamn länkar till det bolagets sida utan fråga", async (t) => {
  const { submit, find, asked } = await companyPage(t);
  await submit("Ericsson");
  assert.deepEqual(asked, []);
  assert.equal(find("section a", "Ericsson").getAttribute("href"), "/ERIC-B");
  assert.throws(() => find("section button"));
});

test("frågor om sidans bolag, med eller utan namn, ställs direkt", async (t) => {
  const { submit, asked } = await companyPage(t);
  await submit("Hur utvecklades marginalen?");
  await submit("Hur gick Volvo jämfört med Ericsson?");
  assert.deepEqual(asked, ["VOLV-B: Hur utvecklades marginalen?", "VOLV-B: Hur gick Volvo jämfört med Ericsson?"]);
});

test("notisen om kortat svar visas bara när API:t anger truncated: true", async (t) => {
  let truncated: boolean | undefined = true;
  const { submit, text } = await companyPage(t, () => Response.json({ ...ANSWER, truncated }));
  await submit("Berätta allt");
  assert.match(text(), /Marginalen var 11,8 %.*har kortats/);

  for (truncated of [false, undefined]) {
    const page = await companyPage(t, () => Response.json({ ...ANSWER, truncated }));
    await page.submit("Berätta allt");
    assert.match(page.text(), /Marginalen var 11,8 %/);
    assert.doesNotMatch(page.text(), /kortats/);
  }
});

const ERRORS: { name: string; reply: () => Response; expected: string }[] = [
  {
    name: "429 visar API:ts text utan dubbel punkt",
    reply: () => Response.json({ detail: "För många anrop. Försök igen om 12 s." }, { status: 429 }),
    expected: "För många anrop. Försök igen om 12 s.",
  },
  {
    name: "422 visar meddelandet ur FastAPI:s lista",
    reply: () => Response.json({ detail: [{ msg: "Frågan måste ha minst 3 tecken." }] }, { status: 422 }),
    expected: "Frågan måste ha minst 3 tecken.",
  },
  {
    name: "429 utan läsbart svar visar statuskoden",
    reply: () => new Response("Too Many Requests", { status: 429 }),
    expected: "Fel vid fråga (429).",
  },
  {
    name: "andra fel visar inte API:ts interna text",
    reply: () => Response.json({ detail: "Internal Server Error" }, { status: 500 }),
    expected: "Fel vid fråga (500).",
  },
];

for (const { name, reply, expected } of ERRORS) {
  test(name, async (t) => {
    const { submit, find } = await companyPage(t, reply);
    await submit("Hej");
    assert.equal(find("[role=alert]").firstChild?.textContent, expected);
  });
}
