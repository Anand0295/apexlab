import React, { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  COMPOUND_SPECS,
  formatLapTime,
  optimizeStrategies,
  simulateStrategy,
} from "../simulation/physics";
import { CarSetup, StrategyPlan, TireCompound } from "../types/apexlab";

interface StrategyViewProps {
  setup: CarSetup;
}

const COMPOUNDS: TireCompound[] = ["soft", "medium", "hard", "intermediate", "wet"];

export const StrategyView: React.FC<StrategyViewProps> = ({ setup }) => {
  const [raceLaps, setRaceLaps] = useState(32);
  const [rainEnabled, setRainEnabled] = useState(false);
  const [rainLap, setRainLap] = useState(16);
  const [rainIntensity, setRainIntensity] = useState(65);

  const [plans, setPlans] = useState<StrategyPlan[]>([
    { id: "A", name: "Strategy A (1-Stop)", stint1: "soft", pit1Lap: 12, stint2: "hard", pit2Lap: null, stint3: "hard" },
    { id: "B", name: "Strategy B (2-Stop)", stint1: "soft", pit1Lap: 10, stint2: "medium", pit2Lap: 21, stint3: "soft" },
    { id: "C", name: "Strategy C (Conservative)", stint1: "medium", pit1Lap: 16, stint2: "hard", pit2Lap: null, stint3: "hard" },
  ]);

  const { results, gapData, fastestId } = useMemo(() => {
    const rLap = rainEnabled ? rainLap : null;
    const raw = plans.map((p) => simulateStrategy(p, setup, raceLaps, rLap, rainIntensity));
    const minTotal = Math.min(...raw.map((r) => r.totalTimeSec));
    const fastest = raw.find((r) => r.totalTimeSec === minTotal)?.id ?? "A";
    const marked = raw.map((r) => ({ ...r, isFastest: r.id === fastest }));

    const cum = [0, 0, 0];
    const rows = [];
    for (let i = 0; i < raceLaps; i++) {
      cum[0] += marked[0].lapTimes[i] ?? 0;
      cum[1] += marked[1].lapTimes[i] ?? 0;
      cum[2] += marked[2].lapTimes[i] ?? 0;
      const leader = Math.min(cum[0], cum[1], cum[2]);
      rows.push({
        lap: i + 1,
        A: Number((cum[0] - leader).toFixed(2)),
        B: Number((cum[1] - leader).toFixed(2)),
        C: Number((cum[2] - leader).toFixed(2)),
      });
    }
    return { results: marked, gapData: rows, fastestId: fastest };
  }, [plans, setup, raceLaps, rainEnabled, rainLap, rainIntensity]);

  const updatePlan = (idx: number, patch: Partial<StrategyPlan>) => {
    setPlans((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleOptimize = () => {
    const opt = optimizeStrategies(setup, raceLaps, rainEnabled ? rainLap : null, rainIntensity);
    updatePlan(0, { ...opt, id: "A", name: "Strategy A (Optimized)" });
  };

  return (
    <div className="bg-[#12151e] border border-zinc-800 rounded-xl p-4 flex flex-col gap-3 h-full overflow-y-auto">
      {/* Top Race Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 text-zinc-300">
            Race Laps: <span className="font-mono font-bold text-white">{raceLaps}</span>
            <input type="range" min={16} max={60} value={raceLaps} onChange={(e) => setRaceLaps(Number(e.target.value))} className="accent-[#e10600]" />
          </label>
          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={rainEnabled} onChange={(e) => setRainEnabled(e.target.checked)} className="accent-[#e10600]" />
            Changing Weather (Rain)
          </label>
          {rainEnabled && (
            <>
              <label className="flex items-center gap-1.5 text-zinc-300">
                Rain Lap: <span className="font-mono text-sky-400">{rainLap}</span>
                <input type="range" min={2} max={raceLaps - 2} value={rainLap} onChange={(e) => setRainLap(Number(e.target.value))} className="accent-sky-500 w-20" />
              </label>
              <label className="flex items-center gap-1.5 text-zinc-300">
                Wetness: <span className="font-mono text-sky-400">{rainIntensity}%</span>
                <input type="range" min={20} max={100} value={rainIntensity} onChange={(e) => setRainIntensity(Number(e.target.value))} className="accent-sky-500 w-20" />
              </label>
            </>
          )}
        </div>
        <button
          onClick={handleOptimize}
          className="px-3 py-1.5 rounded-lg bg-[#e10600] hover:bg-red-700 text-xs font-semibold text-white"
        >
          Optimize Strategy A (1 &amp; 2-Stop)
        </button>
      </div>

      {/* 3 Strategy Builders */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {plans.map((p, idx) => {
          const res = results[idx];
          const isFast = res.id === fastestId;
          return (
            <div
              key={p.id}
              className={`rounded-lg p-3 border ${
                isFast ? "bg-emerald-950/25 border-emerald-500" : "bg-zinc-950 border-zinc-800"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-white">{p.name}</span>
                {isFast && <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500 text-black font-bold">FASTEST</span>}
              </div>
              <div className="text-sm font-mono font-bold text-zinc-100 mb-2">
                Finish: {formatLapTime(res.totalTimeSec)}
              </div>

              <div className="space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Stint 1</span>
                  <select
                    value={p.stint1}
                    onChange={(e) => updatePlan(idx, { stint1: e.target.value as TireCompound })}
                    className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-200"
                  >
                    {COMPOUNDS.map((c) => (
                      <option key={c} value={c}>{COMPOUND_SPECS[c].label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Pit 1 Lap ({p.pit1Lap})</span>
                  <input
                    type="range"
                    min={2}
                    max={raceLaps - 2}
                    value={p.pit1Lap}
                    onChange={(e) => updatePlan(idx, { pit1Lap: Number(e.target.value) })}
                    className="w-24 accent-[#e10600]"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Stint 2</span>
                  <select
                    value={p.stint2}
                    onChange={(e) => updatePlan(idx, { stint2: e.target.value as TireCompound })}
                    className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-200"
                  >
                    {COMPOUNDS.map((c) => (
                      <option key={c} value={c}>{COMPOUND_SPECS[c].label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1 text-zinc-400">
                    <input
                      type="checkbox"
                      checked={p.pit2Lap !== null}
                      onChange={(e) => updatePlan(idx, { pit2Lap: e.target.checked ? Math.min(raceLaps - 2, p.pit1Lap + 8) : null })}
                    />
                    2nd Stop {p.pit2Lap ? `(${p.pit2Lap})` : ""}
                  </label>
                  {p.pit2Lap !== null && (
                    <select
                      value={p.stint3}
                      onChange={(e) => updatePlan(idx, { stint3: e.target.value as TireCompound })}
                      className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-200"
                    >
                      {COMPOUNDS.map((c) => (
                        <option key={c} value={c}>{COMPOUND_SPECS[c].label}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Gap Chart */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 h-52 flex flex-col">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
          Gap to Leader Lap-by-Lap (seconds)
        </div>
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={gapData}>
              <CartesianGrid stroke="#1f2430" strokeDasharray="3 3" />
              <XAxis dataKey="lap" tick={{ fontSize: 10, fill: "#94a3b8" }} />
              <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} width={34} />
              <Tooltip contentStyle={{ background: "#090b10", border: "1px solid #27272a", fontSize: 11 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="A" name="Strategy A" stroke="#e10600" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="B" name="Strategy B" stroke="#38bdf8" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="C" name="Strategy C" stroke="#10b981" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
