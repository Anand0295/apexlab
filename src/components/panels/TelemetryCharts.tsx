import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { COMPOUND_SPECS } from '../../sim/physicsModel';
import type { CarSetup, TelemetrySample } from '../../sim/types';

interface TelemetryChartsProps {
  history: TelemetrySample[];
  setup: CarSetup;
}

export const TelemetryCharts: React.FC<TelemetryChartsProps> = ({ history, setup }) => {
  const spec = COMPOUND_SPECS[setup.compound];

  return (
    <section className="charts-deck" aria-label="Live Telemetry Traces">
      <div className="chart-panel">
        <div className="chart-header">
          <h4>Speed Trace (km/h)</h4>
          <span className="chart-note">Simulated ~10 Hz telemetry stream</span>
        </div>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 6, right: 8, left: -18, bottom: 2 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="t" stroke="#64748b" fontSize={10} hide />
              <YAxis domain={[0, 350]} stroke="#94a3b8" fontSize={10} />
              <Tooltip
                contentStyle={{ background: '#10131a', border: '1px solid #262c3a', fontSize: 11 }}
                labelFormatter={(l) => `t = ${Number(l).toFixed(1)}s`}
              />
              <Line
                type="monotone"
                dataKey="speed"
                name="Speed (km/h)"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="chart-panel">
        <div className="chart-header">
          <h4>Throttle &amp; Brake (%)</h4>
          <span className="chart-note">Green: Throttle · Red: Brake</span>
        </div>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 6, right: 8, left: -18, bottom: 2 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="t" stroke="#64748b" fontSize={10} hide />
              <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={10} />
              <Tooltip
                contentStyle={{ background: '#10131a', border: '1px solid #262c3a', fontSize: 11 }}
                labelFormatter={(l) => `t = ${Number(l).toFixed(1)}s`}
              />
              <Line
                type="monotone"
                dataKey="throttle"
                name="Throttle %"
                stroke="#22c55e"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="brake"
                name="Brake %"
                stroke="#ef4444"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="chart-panel">
        <div className="chart-header">
          <h4>Tire Temperatures (°C)</h4>
          <span className="chart-note">Optimal band: {spec.optTempMin}–{spec.optTempMax}°C</span>
        </div>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 6, right: 8, left: -18, bottom: 2 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="t" stroke="#64748b" fontSize={10} hide />
              <YAxis domain={[35, 130]} stroke="#94a3b8" fontSize={10} />
              <ReferenceArea
                y1={spec.optTempMin}
                y2={spec.optTempMax}
                fill="#22c55e"
                fillOpacity={0.12}
              />
              <Tooltip
                contentStyle={{ background: '#10131a', border: '1px solid #262c3a', fontSize: 11 }}
                labelFormatter={(l) => `t = ${Number(l).toFixed(1)}s`}
              />
              <Line
                type="monotone"
                dataKey="flTemp"
                name="FL °C"
                stroke="#e11d48"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="frTemp"
                name="FR °C"
                stroke="#f97316"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="rlTemp"
                name="RL °C"
                stroke="#38bdf8"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="rrTemp"
                name="RR °C"
                stroke="#a78bfa"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
};
