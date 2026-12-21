import React from "react";
import { RotateCcw } from "lucide-react";
import {
  BASELINE_SETUP,
  COMPOUND_SPECS,
  computeSetupSummary,
  formatLapTime,
} from "../simulation/physics";
import { WORLD_CIRCUITS } from "../simulation/tracks";
import { CarSetup, TireCompound } from "../types/apexlab";

interface CarSetupPanelProps {
  setup: CarSetup;
  onChange: (next: CarSetup) => void;
  lastHint: string;
  onHint: (msg: string) => void;
}

export const CarSetupPanel: React.FC<CarSetupPanelProps> = ({
  setup,
  onChange,
  lastHint,
  onHint,
}) => {
  const baseSummary = computeSetupSummary(BASELINE_SETUP);
  const curSummary = computeSetupSummary(setup);
  const delta = curSummary.predictedLapSec - baseSummary.predictedLapSec;

  const updateField = <K extends keyof CarSetup>(key: K, value: CarSetup[K], hint: string) => {
    onChange({ ...setup, [key]: value });
    onHint(hint);
  };

  return (
    <aside className="bg-[#12151e] border border-zinc-800 rounded-xl p-3.5 flex flex-col gap-3 h-full overflow-y-auto">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
        <div>
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">Car Setup</h2>
          <p className="text-[11px] text-zinc-400">Simulated Engineering Controls</p>
        </div>
        <button
          onClick={() => {
            onChange(BASELINE_SETUP);
            onHint("Reset car to balanced baseline setup.");
          }}
          className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      {/* Predicted Lap Time Card */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase text-zinc-400">Predicted Lap</div>
          <div className="text-lg font-mono font-bold text-white">{formatLapTime(curSummary.predictedLapSec)}</div>
        </div>
        <div
          className={`text-xs font-mono font-bold px-2 py-1 rounded ${
            delta <= 0 ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"
          }`}
        >
          {delta <= 0 ? "" : "+"}
          {delta.toFixed(3)}s
        </div>
      </div>

      {/* World F1 Circuit Selector */}
      <div>
        <div className="text-xs text-zinc-300 font-medium mb-1">World Circuit (24 Tracks)</div>
        <select
          value={setup.circuitId}
          onChange={(e) => {
            const c = WORLD_CIRCUITS.find((w) => w.id === e.target.value);
            updateField("circuitId", e.target.value, `Loaded ${c?.name ?? "circuit"} (${c?.lengthKm ?? 5} km).`);
          }}
          className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-[#e10600]"
        >
          {WORLD_CIRCUITS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.country} — {c.name} ({c.lengthKm} km)
            </option>
          ))}
        </select>
      </div>

      {/* Weather Presets */}
      <div>
        <div className="text-xs text-zinc-300 font-medium mb-1">Weather Condition</div>
        <div className="grid grid-cols-4 gap-1">
          {[
            { label: "Dry", wet: 0 },
            { label: "Damp", wet: 25 },
            { label: "Rain", wet: 55 },
            { label: "Storm", wet: 90 },
          ].map((w) => (
            <button
              key={w.label}
              onClick={() => updateField("trackWetness", w.wet, `Weather set to ${w.label} (${w.wet}% wetness).`)}
              className={`py-1 rounded text-[11px] font-medium border ${
                Math.abs(setup.trackWetness - w.wet) <= 10
                  ? "bg-sky-600 border-sky-500 text-white"
                  : "bg-zinc-900 border-zinc-800 text-zinc-300"
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tire Compound */}
      <div>
        <div className="text-xs text-zinc-300 font-medium mb-1.5">Tire Compound</div>
        <div className="grid grid-cols-3 gap-1">
          {(Object.keys(COMPOUND_SPECS) as TireCompound[]).map((comp) => (
            <button
              key={comp}
              onClick={() =>
                updateField(
                  "tireCompound",
                  comp,
                  `${COMPOUND_SPECS[comp].label}: ${
                    comp === "soft"
                      ? "maximum grip with fastest wear"
                      : comp === "hard"
                      ? "durable stint life with lower peak grip"
                      : comp === "wet" || comp === "intermediate"
                      ? "built to clear standing water in rain"
                      : "balanced grip and wear"
                  }.`
                )
              }
              className={`px-1.5 py-1 rounded text-[11px] font-medium border ${
                setup.tireCompound === comp
                  ? "bg-[#e10600] border-[#e10600] text-white"
                  : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600"
              }`}
            >
              {COMPOUND_SPECS[comp].label.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Sliders */}
      {[
        {
          label: "Front Wing Angle",
          val: `${setup.frontWing} deg`,
          min: 0,
          max: 25,
          step: 1,
          cur: setup.frontWing,
          onSlide: (v: number) =>
            updateField("frontWing", v, "More front wing sharpens turn-in grip but adds slight straight-line drag."),
        },
        {
          label: "Rear Wing Angle",
          val: `${setup.rearWing} deg`,
          min: 0,
          max: 30,
          step: 1,
          cur: setup.rearWing,
          onSlide: (v: number) =>
            updateField("rearWing", v, "More rear wing boosts cornering downforce and lowers top speed via drag."),
        },
        {
          label: "Suspension Stiffness",
          val: `${setup.suspensionStiffness} / 10`,
          min: 1,
          max: 10,
          step: 1,
          cur: setup.suspensionStiffness,
          onSlide: (v: number) =>
            updateField("suspensionStiffness", v, "Stiffer suspension stabilizes the underfloor; softer helps in wet conditions."),
        },
        {
          label: "Brake Balance (Front)",
          val: `${setup.brakeBalance}%`,
          min: 48,
          max: 66,
          step: 1,
          cur: setup.brakeBalance,
          onSlide: (v: number) =>
            updateField(
              "brakeBalance",
              v,
              v > 62 ? "Warning: >62% front bias risks front tire lockups!" : "Balanced front/rear braking stability."
            ),
        },
        {
          label: "Tire Pressure",
          val: `${setup.tirePressure.toFixed(1)} psi`,
          min: 18,
          max: 26,
          step: 0.5,
          cur: setup.tirePressure,
          onSlide: (v: number) =>
            updateField("tirePressure", v, "Optimal contact patch sits near 22.0 psi."),
        },
        {
          label: "Track Wetness",
          val: `${setup.trackWetness}%`,
          min: 0,
          max: 100,
          step: 5,
          cur: setup.trackWetness,
          onSlide: (v: number) =>
            updateField("trackWetness", v, "Standing water sharply reduces slick tire grip; switch to Inter or Wet."),
        },
      ].map((s) => (
        <div key={s.label}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-zinc-300">{s.label}</span>
            <span className="font-mono text-zinc-100 font-semibold">{s.val}</span>
          </div>
          <input
            type="range"
            min={s.min}
            max={s.max}
            step={s.step}
            value={s.cur}
            onChange={(e) => s.onSlide(Number(e.target.value))}
            className="w-full accent-[#e10600]"
          />
        </div>
      ))}

      {/* Decision explanation */}
      <div className="mt-auto bg-zinc-950/90 border border-zinc-800 rounded-lg p-2.5 text-[11px] text-zinc-300">
        <span className="text-[#e10600] font-semibold uppercase block mb-0.5">Engineer Note</span>
        {lastHint}
      </div>
    </aside>
  );
};
