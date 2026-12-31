import { Sparkles, Trophy } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  COMPOUND_SPECS,
  formatRaceTime,
  optimizeStrategies,
  simulateStrategyPlan,
} from '../../sim/physicsModel';
import type {
  CarSetup,
  LiveryId,
  StrategyPlan,
  TireCompound,
  WeatherScenario,
} from '../../sim/types';

interface StrategyViewProps {
  setup: CarSetup;
  livery: LiveryId;
}

const COMPOUNDS: TireCompound[] = ['Soft', 'Medium', 'Hard', 'Intermediate', 'Wet'];

const INITIAL_PLANS: StrategyPlan[] = [
  {
    id: 'A',
    name: 'Plan A · Aggressive 1-Stop',
    stops: 1,
    startCompound: 'Soft',
    stint2Compound: 'Hard',
    stint3Compound: 'Medium',
    pitLap1: 16,
    pitLap2: 34,
  },
  {
    id: 'B',
    name: 'Plan B · Balanced 1-Stop',
    stops: 1,
    startCompound: 'Medium',
    stint2Compound: 'Hard',
    stint3Compound: 'Soft',
    pitLap1: 22,
    pitLap2: 36,
  },
  {
    id: 'C',
    name: 'Plan C · Attack 2-Stop',
    stops: 2,
    startCompound: 'Soft',
    stint2Compound: 'Medium',
    stint3Compound: 'Soft',
    pitLap1: 14,
    pitLap2: 32,
  },
];

export const StrategyView: React.FC<StrategyViewProps> = ({ setup, livery }) => {
  const [raceDistance, setRaceDistance] = useState(48);
  const [weather, setWeather] = useState<WeatherScenario>('dry');
  const [plans, setPlans] = useState<StrategyPlan[]>(INITIAL_PLANS);
  const [optNote, setOptNote] = useState<string | null>(null);

  const updatePlan = (idx: number, patch: Partial<StrategyPlan>) => {
    setPlans((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
    setOptNote(null);
  };

  const results = useMemo(() => {
    const raw = plans.map((p) => simulateStrategyPlan(p, raceDistance, weather, setup, livery));
    const minTotal = Math.min(...raw.map((r) => r.totalTimeS));
    return raw.map((r) => ({
      ...r,
      isFastest: Math.abs(r.totalTimeS - minTotal) < 0.05,
      gapToFastestS: r.totalTimeS - minTotal,
    }));
  }, [plans, raceDistance, weather, setup, livery]);

  const gapChartData = useMemo(() => {
    const rows = [];
    for (let i = 0; i < raceDistance; i++) {
      const a = results[0].laps[i];
      const b = results[1].laps[i];
      const c = results[2].laps[i];
      rows.push({
        lap: i + 1,
        planA: 0,
        planB: Number((b.cumTimeS - a.cumTimeS).toFixed(2)),
        planC: Number((c.cumTimeS - a.cumTimeS).toFixed(2)),
        wetness: a.wetnessPct,
      });
    }
    return rows;
  }, [results, raceDistance]);

  const handleOptimize = () => {
    const { bestPlan, explanation } = optimizeStrategies(raceDistance, weather, setup, livery);
    setPlans((prev) =>
      prev.map((p, i) =>
        i === 0 ? { ...bestPlan, id: 'A', name: bestPlan.name } : p
      )
    );
    setOptNote(explanation);
  };

  return (
    <div className="center-viewport-stack strategy-wrap">
      <div className="viewport-toolbar">
        <div>
          <span className="badge-dot" />
          <strong>RACE STRATEGY SIMULATOR &amp; OPTIMIZER</strong> · 21.4s Pit Lane Loss
        </div>

        <div className="toolbar-actions">
          <div className="wind-slider-inline">
            <label htmlFor="raceDistSlider">
              Distance: <strong>{raceDistance} Laps</strong>
            </label>
            <input
              id="raceDistSlider"
              type="range"
              min={20}
              max={66}
              step={2}
              value={raceDistance}
              onChange={(e) => {
                const nextDist = Number(e.target.value);
                setRaceDistance(nextDist);
                setPlans((prev) =>
                  prev.map((p) => ({
                    ...p,
                    pitLap1: Math.min(nextDist - 4, p.pitLap1),
                    pitLap2: Math.min(nextDist - 2, Math.max(p.pitLap1 + 3, p.pitLap2)),
                  }))
                );
              }}
            />
          </div>

          <select
            aria-label="Race weather scenario"
            value={weather}
            onChange={(e) => setWeather(e.target.value as WeatherScenario)}
          >
            <option value="dry">Dry Track (0% Rain)</option>
            <option value="dry-to-rain">Dry → Mid-Race Rain</option>
            <option value="wet-to-dry">Wet Start → Drying Track</option>
          </select>

          <button type="button" className="primary-btn" onClick={handleOptimize}>
            <Sparkles size={14} />
            Auto-Optimize Plan A
          </button>
        </div>
      </div>

      {optNote && (
        <div className="optimizer-banner">
          <strong>Optimizer Result:</strong> {optNote}
        </div>
      )}

      <div className="strategy-cards">
        {plans.map((plan, idx) => {
          const res = results[idx];
          return (
            <div
              key={plan.id}
              className={`strategy-card ${res.isFastest ? 'fastest' : ''}`}
            >
              <div className="strategy-card-top">
                <span className="plan-title">{plan.name}</span>
                {res.isFastest && (
                  <span className="fastest-pill">
                    <Trophy size={12} /> FASTEST PLAN
                  </span>
                )}
              </div>

              <div className="strategy-time-row">
                <span className="total-time">{formatRaceTime(res.totalTimeS)}</span>
                <span className={`delta-pill ${res.isFastest ? 'good' : 'bad'}`}>
                  {res.isFastest ? 'Baseline P1' : `+${res.gapToFastestS.toFixed(1)}s`}
                </span>
              </div>

              <div className="strategy-inputs">
                <div className="input-row">
                  <label>Stops</label>
                  <div className="segmented">
                    {([1, 2] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`seg-btn ${plan.stops === s ? 'active' : ''}`}
                        onClick={() => updatePlan(idx, { stops: s })}
                      >
                        {s}-Stop
                      </button>
                    ))}
                  </div>
                </div>

                <div className="input-row">
                  <label>Stint 1 Tire</label>
                  <select
                    aria-label={`${plan.name} start compound`}
                    value={plan.startCompound}
                    onChange={(e) =>
                      updatePlan(idx, { startCompound: e.target.value as TireCompound })
                    }
                  >
                    {COMPOUNDS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="input-row">
                  <label>Pit 1 Lap: <strong>L{plan.pitLap1}</strong></label>
                  <input
                    type="range"
                    min={4}
                    max={Math.max(6, raceDistance - (plan.stops === 2 ? 8 : 3))}
                    value={plan.pitLap1}
                    onChange={(e) => {
                      const l1 = Number(e.target.value);
                      updatePlan(idx, {
                        pitLap1: l1,
                        pitLap2: Math.max(l1 + 4, plan.pitLap2),
                      });
                    }}
                  />
                </div>

                <div className="input-row">
                  <label>Stint 2 Tire</label>
                  <select
                    aria-label={`${plan.name} stint 2 compound`}
                    value={plan.stint2Compound}
                    onChange={(e) =>
                      updatePlan(idx, { stint2Compound: e.target.value as TireCompound })
                    }
                  >
                    {COMPOUNDS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {plan.stops === 2 && (
                  <>
                    <div className="input-row">
                      <label>Pit 2 Lap: <strong>L{plan.pitLap2}</strong></label>
                      <input
                        type="range"
                        min={plan.pitLap1 + 3}
                        max={raceDistance - 2}
                        value={plan.pitLap2}
                        onChange={(e) =>
                          updatePlan(idx, { pitLap2: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="input-row">
                      <label>Stint 3 Tire</label>
                      <select
                        aria-label={`${plan.name} stint 3 compound`}
                        value={plan.stint3Compound}
                        onChange={(e) =>
                          updatePlan(idx, { stint3Compound: e.target.value as TireCompound })
                        }
                      >
                        {COMPOUNDS.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>

              {/* Stint Visual Strip */}
              <div className="stint-bar" aria-label="Stint timeline">
                <div
                  className="stint-seg"
                  style={{
                    width: `${(plan.pitLap1 / raceDistance) * 100}%`,
                    background: COMPOUND_SPECS[plan.startCompound].color,
                    color: plan.startCompound === 'Hard' || plan.startCompound === 'Medium' ? '#0b0d12' : '#fff',
                  }}
                >
                  {plan.startCompound[0]} ({plan.pitLap1})
                </div>
                {plan.stops === 1 ? (
                  <div
                    className="stint-seg"
                    style={{
                      width: `${((raceDistance - plan.pitLap1) / raceDistance) * 100}%`,
                      background: COMPOUND_SPECS[plan.stint2Compound].color,
                      color: plan.stint2Compound === 'Hard' || plan.stint2Compound === 'Medium' ? '#0b0d12' : '#fff',
                    }}
                  >
                    {plan.stint2Compound[0]} ({raceDistance - plan.pitLap1})
                  </div>
                ) : (
                  <>
                    <div
                      className="stint-seg"
                      style={{
                        width: `${((plan.pitLap2 - plan.pitLap1) / raceDistance) * 100}%`,
                        background: COMPOUND_SPECS[plan.stint2Compound].color,
                        color: plan.stint2Compound === 'Hard' || plan.stint2Compound === 'Medium' ? '#0b0d12' : '#fff',
                      }}
                    >
                      {plan.stint2Compound[0]} ({plan.pitLap2 - plan.pitLap1})
                    </div>
                    <div
                      className="stint-seg"
                      style={{
                        width: `${((raceDistance - plan.pitLap2) / raceDistance) * 100}%`,
                        background: COMPOUND_SPECS[plan.stint3Compound].color,
                        color: plan.stint3Compound === 'Hard' || plan.stint3Compound === 'Medium' ? '#0b0d12' : '#fff',
                      }}
                    >
                      {plan.stint3Compound[0]} ({raceDistance - plan.pitLap2})
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="strategy-chart-card">
        <div className="chart-header">
          <h4>Cumulative Time Gap vs. Plan A (Seconds · Lower is Faster)</h4>
          <span className="chart-note">Simulated race progression including pit loss &amp; track wetness</span>
        </div>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={gapChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
              <XAxis dataKey="lap" stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `L${v}`} />
              <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}s`} />
              <Tooltip
                contentStyle={{ background: '#11151d', border: '1px solid #2a3140', fontSize: 12 }}
                labelFormatter={(l) => `Lap ${l}`}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="planA" name="Plan A (Ref)" stroke="#e11d48" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="planB" name="Plan B Gap (s)" stroke="#38bdf8" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="planC" name="Plan C Gap (s)" stroke="#facc15" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
