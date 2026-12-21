import React from "react";
import { formatLapTime } from "../simulation/physics";
import { TelemetrySnapshot } from "../types/apexlab";

interface TelemetryPanelProps {
  telemetry: TelemetrySnapshot;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({ telemetry }) => {
  return (
    <aside className="bg-[#12151e] border border-zinc-800 rounded-xl p-3.5 flex flex-col gap-2.5 h-full overflow-y-auto">
      <div className="border-b border-zinc-800 pb-2">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider">Live Telemetry</h2>
        <p className="text-[11px] text-zinc-400">Simulated Educational Channel</p>
      </div>

      {telemetry.frontLockRisk && (
        <div className="bg-red-500/20 border border-red-500 rounded-lg px-2.5 py-1.5 text-xs text-red-300 font-semibold">
          FRONT TIRE LOCKUP RISK (Brake Bias &gt; 62%)
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2">
          <div className="text-[10px] text-zinc-400 uppercase">Speed</div>
          <div className="text-xl font-mono font-bold text-white">{telemetry.speedKmh} <span className="text-xs text-zinc-400">km/h</span></div>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2">
          <div className="text-[10px] text-zinc-400 uppercase">Gear / RPM</div>
          <div className="text-xl font-mono font-bold text-[#e10600]">G{telemetry.gear} <span className="text-xs text-zinc-300">{telemetry.rpm}</span></div>
        </div>
      </div>

      {/* Throttle & Brake Bars */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 space-y-2">
        <div>
          <div className="flex justify-between text-[11px] mb-0.5">
            <span className="text-zinc-400">Throttle</span>
            <span className="font-mono text-emerald-400">{telemetry.throttle}%</span>
          </div>
          <div className="h-1.5 bg-zinc-800 rounded overflow-hidden">
            <div className="h-full bg-emerald-500" style={{ width: `${telemetry.throttle}%` }} />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-[11px] mb-0.5">
            <span className="text-zinc-400">Braking</span>
            <span className="font-mono text-red-400">{telemetry.brake}%</span>
          </div>
          <div className="h-1.5 bg-zinc-800 rounded overflow-hidden">
            <div className="h-full bg-[#e10600]" style={{ width: `${telemetry.brake}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2">
          <div className="text-[10px] text-zinc-400 uppercase">Long. Accel</div>
          <div className="font-mono font-semibold text-zinc-100">{telemetry.accelG} G</div>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2">
          <div className="text-[10px] text-zinc-400 uppercase">Fuel Load</div>
          <div className="font-mono font-semibold text-zinc-100">{telemetry.fuelKg} kg</div>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2">
          <div className="text-[10px] text-zinc-400 uppercase">Tire Temp</div>
          <div className="font-mono font-semibold text-amber-400">{telemetry.tireTempC} C</div>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2">
          <div className="text-[10px] text-zinc-400 uppercase">Tire Wear</div>
          <div className="font-mono font-semibold text-zinc-100">{telemetry.tireWearPct}%</div>
        </div>
      </div>

      {/* Lap & Sectors */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 text-xs space-y-1">
        <div className="flex justify-between">
          <span className="text-zinc-400">Lap</span>
          <span className="font-mono font-bold text-white">{telemetry.lap}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-400">Current Lap</span>
          <span className="font-mono text-zinc-200">{telemetry.currentLapTime.toFixed(2)}s</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-400">Last Lap</span>
          <span className="font-mono text-emerald-400">{telemetry.lastLapTime ? formatLapTime(telemetry.lastLapTime) : "--"}</span>
        </div>
        <div className="grid grid-cols-3 gap-1 pt-1 border-t border-zinc-800 text-[11px] font-mono text-zinc-300">
          <span>S1: {telemetry.sector1 || "--"}</span>
          <span>S2: {telemetry.sector2 || "--"}</span>
          <span>S3: {telemetry.sector3 || "--"}</span>
        </div>
      </div>
    </aside>
  );
};
