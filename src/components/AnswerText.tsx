import { Fragment } from "react";
import type { Block, Inline } from "@/lib/answer";

interface CiteProps {
  /** Sidor som backend angav som källor — bara de blir klickbara. */
  sources: number[];
  activePage: number | null;
  onCite: (page: number) => void;
}

/** Siffror sätts i mono så att de går att skumma. */
function Text({ text }: { text: string }) {
  return text.split(/(\S*\d\S*)/).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="font-mono text-[.92em] font-semibold text-ivory">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function InlineText({ content, ...cite }: { content: Inline[] } & CiteProps) {
  const { sources, activePage, onCite } = cite;
  return content.map((node, i) => {
    if (node.type === "text") return <Text key={i} text={node.text} />;
    if (node.type === "bold") {
      return (
        <strong key={i} className="font-semibold text-ivory">
          <InlineText content={node.children} {...cite} />
        </strong>
      );
    }
    if (!node.pages.every((p) => sources.includes(p))) return <Fragment key={i}>{node.raw}</Fragment>;
    return node.pages.map((page) => (
      <button
        key={`${i}-${page}`}
        type="button"
        onClick={() => onCite(page)}
        aria-pressed={activePage === page}
        aria-label={`Visa källa: sida ${page} i rapporten`}
        className={`mx-0.5 inline-block rounded-[5px] border px-1.5 font-mono text-[11px] leading-[1.6] transition-colors duration-200 ${
          activePage === page
            ? "border-verm bg-verm text-ink"
            : "border-[rgba(255,79,46,.35)] bg-[rgba(255,79,46,.05)] text-verm hover:bg-[rgba(255,79,46,.16)]"
        }`}
      >
        s.&nbsp;{page}
      </button>
    ));
  });
}

/** Ritar ett tolkat AI-svar (se lib/answer.ts) med klickbara sidcitat. */
export default function AnswerText({ blocks, ...cite }: { blocks: Block[] } & CiteProps) {
  return (
    <div className="space-y-4 text-[15.5px] leading-[1.75] text-ivory-2 [overflow-wrap:anywhere]">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            return (
              <h3 key={i} className="pt-1 font-serif text-[19px] font-bold leading-[1.3] text-ivory">
                <InlineText content={block.content} {...cite} />
              </h3>
            );
          case "paragraph":
            return (
              <p key={i} className="whitespace-pre-line">
                <InlineText content={block.content} {...cite} />
              </p>
            );
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List
                key={i}
                start={block.ordered ? block.start : undefined}
                className={`space-y-2 pl-5 marker:text-verm ${block.ordered ? "list-decimal" : "list-disc"}`}
              >
                {block.items.map((item, j) => (
                  <li key={j}>
                    <InlineText content={item} {...cite} />
                  </li>
                ))}
              </List>
            );
          }
          case "table":
            return (
              <div key={i} className="overflow-x-auto [overflow-wrap:normal]">
                <table className="w-full text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-hair-2 text-ivory">
                      {block.head.map((cell, j) => (
                        <th key={j} className="py-2 pr-5 font-medium">
                          <InlineText content={cell} {...cite} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="border-b border-hair">
                        {row.map((cell, j) => (
                          <td key={j} className="py-2 pr-5">
                            <InlineText content={cell} {...cite} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
