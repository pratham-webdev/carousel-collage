import { useEffect, useState } from "react";
import type Konva from "konva";

type Stats = { fps: number; worstMs: number; draws: number; memMb: number | null; openMs: number | null };

type Props = { stageRef: React.RefObject<Konva.Stage | null> };

/**
 * Dev overlay (PLAN.md §7.7): frames per second, worst frame time,
 * Konva layer draws per second, and JS heap size where Chrome exposes it.
 */
export function PerfOverlay({ stageRef }: Props) {
  const [stats, setStats] = useState<Stats>({ fps: 0, worstMs: 0, draws: 0, memMb: null, openMs: null });

  useEffect(() => {
    let frames = 0;
    let worst = 0;
    let draws = 0;
    let last = performance.now();
    let windowStart = last;
    let raf = 0;

    const layers = stageRef.current?.getLayers() ?? [];
    const onDraw = () => {
      draws++;
    };
    for (const layer of layers) layer.on("draw.perf", onDraw);

    const tick = (now: number) => {
      frames++;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - windowStart >= 1000) {
        const seconds = (now - windowStart) / 1000;
        const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
        const open = performance.getEntriesByName("editor:open", "measure")[0];
        setStats({
          fps: Math.round(frames / seconds),
          worstMs: Math.round(worst),
          draws: Math.round(draws / seconds),
          memMb: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
          openMs: open ? Math.round(open.duration) : null,
        });
        frames = 0;
        worst = 0;
        draws = 0;
        windowStart = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      for (const layer of layers) layer.off("draw.perf");
    };
  }, [stageRef]);

  const slow = stats.worstMs > 32;
  return (
    <div className="perf-overlay" aria-live="off">
      <div>
        <b>{stats.fps}</b> fps
      </div>
      <div className={slow ? "perf-bad" : undefined}>worst {stats.worstMs} ms</div>
      <div>{stats.draws} draws/s</div>
      {stats.memMb !== null && <div>{stats.memMb} MB heap</div>}
      {stats.openMs !== null && <div>open {stats.openMs} ms</div>}
    </div>
  );
}
