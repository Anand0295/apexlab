import React from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartPoint } from "../types/apexlab";

interface TelemetryChartsProps {
  history: ChartPoint[];
}

export const TelemetryCharts: React.FC<TelemetryChartsProps> = ({ history }) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
      <div className="bg-[#12151e] border border-zinc-800 rounded-xl p-2.5 h-44 flex flex-col">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">Speed (km/h)</div>
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history}>
              <CartesianGrid stroke="#1f2430" strokeDasharray="3 3" />
              <XAxis dataKey="t" hide />
              <YAxis domain={[50, 350]} tick={{ fontSize: 10, fill: "#94a3b8" }} width={30} />
              <Tooltip contentStyle={{ background: "#090b10", border: "1px solid #27272a", fontSize: 11 }} />
              <Line type="monotone" dataKey="speed" stroke="#38bdf8" dot={false} strokeWidth={2} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-[#12151e] border border-zinc-800 rounded-xl p-2.5 h-44 flex flex-col">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">Throttle &amp; Brake (%)</div>
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history}>
              <CartesianGrid stroke="#1f2430" strokeDasharray="3 3" />
              <XAxis dataKey="t" hide />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#94a3b8" }} width={30} />
              <Tooltip contentStyle={{ background: "#090b10", border: "1px solid #27272a", fontSize: 11 }} />
              <Line type="monotone" dataKey="throttle" stroke="#10b981" dot={false} strokeWidth={2} isAnimationActive={false} />
              <Line type="monotone" dataKey="brake" stroke="#e10600" dot={false} strokeWidth={2} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-[#12151e] border border-zinc-800 rounded-xl p-2.5 h-44 flex flex-col">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">Tire Temperature (C)</div>
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history}>
              <CartesianGrid stroke="#1f2430" strokeDasharray="3 3" />
              <XAxis dataKey="t" hide />
              <YAxis domain={[40, 130]} tick={{ fontSize: 10, fill: "#94a3b8" }} width={30} />
              <Tooltip contentStyle={{ background: "#090b10", border: "1px solid #27272a", fontSize: 11 }} />
              <Line type="monotone" dataKey="tireTemp" stroke="#f59e0b" dot={false} strokeWidth={2} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
