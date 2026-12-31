/** Visas i stället för analys när bolagets rapport inte är indexerad än. */
export default function ReportPending({ as: Heading, name }: { as: "h2" | "h3"; name: string }) {
  return (
    <>
      <Heading className="font-serif text-[20px] font-bold">Rapport kommer snart för {name}</Heading>
      <p className="mt-1.5 max-w-[560px] text-[14px] text-ivory-2">
        Vi har inte läst in bolagets senaste rapport än. AI:n svarar bara utifrån faktiska rapporter, så frågor och
        nyckeltal blir tillgängliga när den är på plats.
      </p>
    </>
  );
}
