const HEADING = {
  h1: "max-w-[680px] font-serif text-[clamp(34px,4.6vw,54px)] font-extrabold leading-[1.06] tracking-[-.014em]",
  h2: "font-serif text-[20px] font-bold",
  h3: "font-serif text-[20px] font-bold",
};

/** Visas i stället för analys när bolagets rapport inte är indexerad än. */
export default function ReportPending({ as: Heading, name }: { as: keyof typeof HEADING; name: string }) {
  return (
    <>
      <Heading className={HEADING[Heading]}>Rapport kommer snart för {name}</Heading>
      <p className={`max-w-[560px] text-ivory-2 ${Heading === "h1" ? "mt-5 text-[15px]" : "mt-1.5 text-[14px]"}`}>
        Vi har inte läst in bolagets senaste rapport än. AI:n svarar bara utifrån faktiska rapporter, så frågor och
        nyckeltal blir tillgängliga när den är på plats.
      </p>
    </>
  );
}
