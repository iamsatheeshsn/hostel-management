"use client";

import { useEffect, useState } from "react";

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const span = (mins: number) => {
  if (mins < 1) return "less than a minute";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m} min`;
};

/**
 * Live countdown for a meal window today: "Ends in 25 min" while serving (with a progress bar),
 * "Starts in 1h 05m" before it opens. Updates every 20 seconds.
 */
export function MealCountdown({ start, end }: { start: string; end: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNow(d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60);
    };
    tick();
    const t = setInterval(tick, 20000);
    return () => clearInterval(t);
  }, []);

  const s = minutesOf(start);
  const e = minutesOf(end);
  if (now === null) return <div className="h-[34px]" />;
  const serving = now >= s && now < e;
  const progress = serving ? (now - s) / (e - s) : now >= e ? 1 : 0;
  const label = serving ? `Ends in ${span(Math.ceil(e - now))}` : now < s ? `Starts in ${span(Math.ceil(s - now))}` : "Finished";

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[12px] font-semibold">
        <span className="text-white/90">{label}</span>
        {serving && <span className="text-white/60">{Math.round(progress * 100)}%</span>}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-saffron-400 shadow-[0_0_12px] shadow-saffron-400/70 transition-[width] duration-700" style={{ width: `${Math.max(serving ? 4 : 0, progress * 100)}%` }} />
      </div>
    </div>
  );
}
