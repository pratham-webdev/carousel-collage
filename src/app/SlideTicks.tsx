/** Small marks under a carousel's picture, where one slide ends and the next begins. */
export function SlideTicks({ slides }: { slides: number }) {
  if (slides < 2) return null;
  return (
    <span className="ticks" aria-hidden>
      {Array.from({ length: slides - 1 }, (_, i) => (
        <i key={i} style={{ left: `${((i + 1) * 100) / slides}%` }} />
      ))}
    </span>
  );
}
