/** Kör högst `max` uppgifter samtidigt; resten väntar på sin tur. */
export function createLimiter(max: number) {
  let active = 0;
  const waiting: (() => void)[] = [];

  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    else active += 1;
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next(); // platsen lämnas över direkt
      else active -= 1;
    }
  };
}

export type Limiter = ReturnType<typeof createLimiter>;
