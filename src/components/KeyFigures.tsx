"use client";

import { useEffect, useState } from "react";
import MetricValue from "@/components/MetricValue";
import { getMetrics } from "@/lib/api";
import type { MetricsResponse } from "@/lib/types";

const ML = "font-mono text-[10px] font-medium uppercase tracking-[.16em]";
const MAX_FIGURES = 4;

/* Extraktionen är dyr i backend — hämta en gång per bolag och sidladdning. */
const cache = new Map<string, Promise<MetricsResponse>>();

function loadMetrics(ticker: string): Promise<MetricsResponse> {
  let request = cache.get(ticker);
  if (!request) {
    request = getMetrics(ticker);
    request.catch(() => cache.delete(ticker));
    cache.set(ticker, request);
  }
  return request;
}

/** Kompakt rad med bolagets viktigaste nyckeltal. Döljs om de inte kan hämtas. */
export default function KeyFigures({ ticker }: { ticker: string }) {
  const [data, setData] = useState<MetricsResponse | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    loadMetrics(ticker)
      .then((res) => alive && setData(res))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [ticker]);

  if (data === null || data?.metrics.length === 0) return null;

  return (
    <section aria-label="Nyckeltal ur rapporten" className="border-t border-hair px-8 py-5 max-[640px]:px-5">
      <div className={`${ML} mb-3 text-brass`}>Nyckeltal{data?.quarter ? ` · ${data.quarter}` : ""}</div>
      <dl className="grid min-h-[62px] grid-cols-4 gap-x-6 gap-y-4 max-[760px]:min-h-[140px] max-[760px]:grid-cols-2">
        {data?.metrics.slice(0, MAX_FIGURES).map((m) => (
          <div key={m.label} className="min-w-0">
            <dt className="truncate text-[12px] text-mute" title={m.label}>
              {m.label}
            </dt>
            <dd className="font-mono text-[15px] font-bold text-ivory">
              <MetricValue value={m.value} unit={m.unit} />
              <span className="block text-[9.5px] font-normal uppercase tracking-[.1em] text-mute">
                s. {m.page_number}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
