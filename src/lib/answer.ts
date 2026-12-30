/* Tolkar AI-svarens lätta markdown (stycken, listor, tabeller, fetstil) och
   sidcitaten "[s. 12]" till en struktur som UI:t kan rita utan rå HTML. */

export type Inline =
  | { type: "text"; text: string }
  | { type: "bold"; children: Inline[] }
  | { type: "cite"; pages: number[]; raw: string };

export type Block =
  | { type: "paragraph" | "heading"; content: Inline[] }
  | { type: "list"; ordered: boolean; start: number; items: Inline[][] }
  | { type: "table"; head: Inline[][]; rows: Inline[][][] };

/* [s. 12], [s. 3, 5], [s. 3, s. 5], [s. 12–13], [s. 3 och 5]. Annat innehåll i
   hakparenteser lämnas som text hellre än att feltolkas som sidnummer. */
const PAGE = "(?:s\\.?\\s*|sid(?:a|an|orna|or)?\\.?\\s*)";
const CITE = `\\[${PAGE}\\d+(?:\\s*(?:,|;|&|–|-|och)\\s*${PAGE}?\\d+)*\\]`;
const TOKEN = new RegExp(`(\\*\\*.+?\\*\\*|${CITE})`, "gi");
const CITE_ONLY = new RegExp(`^${CITE}$`, "i");

const MAX_RANGE = 20;

function citePages(raw: string): number[] {
  const pages = new Set<number>();
  for (const [, from, to] of raw.matchAll(/(\d+)(?:\s*[–-]\s*(?:s\.?\s*)?(\d+))?/gi)) {
    const start = Number(from);
    const end = to ? Number(to) : start;
    pages.add(start);
    if (end > start && end - start <= MAX_RANGE) {
      for (let p = start + 1; p <= end; p++) pages.add(p);
    } else {
      pages.add(end);
    }
  }
  return [...pages];
}

export function parseInline(text: string): Inline[] {
  return text
    .split(TOKEN)
    .filter(Boolean)
    .map((part): Inline => {
      if (CITE_ONLY.test(part)) return { type: "cite", pages: citePages(part), raw: part };
      if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) {
        return { type: "bold", children: parseInline(part.slice(2, -2)) };
      }
      return { type: "text", text: part };
    });
}

const splitRow = (line: string) =>
  line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => parseInline(cell.trim()));

export function parseAnswer(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let afterBlank = true;

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "paragraph", content: parseInline(paragraph.join("\n")) });
      paragraph = [];
    }
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    const last = blocks.at(-1);

    if (!line || /^([-*_])\1{2,}$/.test(line)) {
      flush();
      afterBlank = true;
      continue;
    }

    const heading = line.match(/^#{1,6}\s+(.+)$/);
    const bullet = line.match(/^[-*•]\s+(.+)$/);
    const numbered = line.match(/^(\d+)[.)]\s+(.+)$/);

    if (heading) {
      flush();
      blocks.push({ type: "heading", content: parseInline(heading[1].replace(/\*\*/g, "")) });
    } else if (bullet || numbered) {
      const hadParagraph = paragraph.length > 0;
      flush();
      const ordered = numbered !== null;
      const item = parseInline(bullet ? bullet[1] : numbered![2]);
      if (!hadParagraph && last?.type === "list" && last.ordered === ordered) {
        last.items.push(item);
      } else {
        blocks.push({ type: "list", ordered, start: numbered ? Number(numbered[1]) : 1, items: [item] });
      }
    } else if (line.startsWith("|") && line.endsWith("|")) {
      flush();
      if (/^[\s|:-]+$/.test(line)) {
        afterBlank = false;
        continue;
      }
      if (!afterBlank && last?.type === "table") last.rows.push(splitRow(line));
      else blocks.push({ type: "table", head: splitRow(line), rows: [] });
    } else if (!afterBlank && paragraph.length === 0 && last?.type === "list") {
      last.items.at(-1)!.push(...parseInline(` ${line}`));
    } else {
      paragraph.push(line);
    }
    afterBlank = false;
  }
  flush();
  return blocks;
}

/** Alla sidor som svaret faktiskt citerar. */
export function citedPages(blocks: Block[]): Set<number> {
  const pages = new Set<number>();
  const visit = (content: Inline[]) => {
    for (const node of content) {
      if (node.type === "cite") node.pages.forEach((p) => pages.add(p));
      if (node.type === "bold") visit(node.children);
    }
  };
  for (const block of blocks) {
    if (block.type === "list") block.items.forEach(visit);
    else if (block.type === "table") [block.head, ...block.rows].forEach((row) => row.forEach(visit));
    else visit(block.content);
  }
  return pages;
}
