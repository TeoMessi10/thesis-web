/** Nyckeltal exakt som i rapporten. Enheten dubbleras inte om värdet redan
    slutar med den (t.ex. "57,0%"). */
export default function MetricValue({ value, unit }: { value: string; unit: string | null }) {
  return (
    <>
      {value}
      {unit && !value.endsWith(unit) && (
        <span className="ml-1.5 text-[10.5px] font-normal text-mute">{unit}</span>
      )}
    </>
  );
}
