import React, { useCallback, useEffect, useState } from "react";
import { Play, Square } from "lucide-react";
import { CarSetupPanel } from "./components/CarSetupPanel";
import { CircuitView } from "./components/CircuitView";
import { GarageView } from "./components/GarageView";
import { StrategyView } from "./components/StrategyView";
import { TelemetryCharts } from "./components/TelemetryCharts";
import { TelemetryPanel } from "./components/TelemetryPanel";
import { WindTunnelView } from "./components/WindTunnelView";
import { BASELINE_SETUP, computeAero } from "./simulation/physics";
import { CarSetup, ChartPoint, TelemetrySnapshot, ViewMode } from "./types/apexlab";

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  speedKmh: 218,
  rpm: 11200,
  gear: 6,
  throttle: 88,
  brake: 0,
  accelG: 0.9,
  tireTempC: 91.5,
  tireWearPct: 4.2,
  fuelKg: 52.0,
  lap: 1,
  sector1: 26.4,
  sector2: 28.1,
  sector3: 27.9,
  currentLapTime: 18.4,
  lastLapTime: 82.4,
  downforceN: 6850,
  dragN: 2140,
  aeroBalancePct: 43.2,
  frontLockRisk: false,
};

export function App() {
  const [view, setView] = useState<ViewMode>("garage");
  const [setup, setSetup] = useState<CarSetup>(BASELINE_SETUP);
  const [hint, setHint] = useState("Adjust any slider on the left to test how setup affects lap time.");
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [history, setHistory] = useState<ChartPoint[]>([
    { t: 0, speed: 190, throttle: 80, brake: 0, tireTemp: 88 },
    { t: 1, speed: 245, throttle: 100, brake: 0, tireTemp: 90 },
    { t: 2, speed: 140, throttle: 0, brake: 85, tireTemp: 93 },
    { t: 3, speed: 218, throttle: 88, brake: 0, tireTemp: 91.5 },
  ]);
  const [demoActive, setDemoActive] = useState(false);

  // Sync static aero telemetry when not actively running Circuit
  useEffect(() => {
    if (view !== "circuit") {
      const aero = computeAero(setup, 250);
      setTelemetry((prev) => ({
        ...prev,
        downforceN: Math.round(aero.downforceN),
        dragN: Math.round(aero.dragN),
        aeroBalancePct: Number(aero.aeroBalancePct.toFixed(1)),
        frontLockRisk: setup.brakeBalance > 62,
      }));
    }
  }, [setup, view]);

  const handleTelemetryTick = useCallback((snap: TelemetrySnapshot) => {
    setTelemetry(snap);
    setHistory((prev) => {
      const next = [
        ...prev,
        {
          t: prev.length ? prev[prev.length - 1].t + 1 : 0,
          speed: snap.speedKmh,
          throttle: snap.throttle,
          brake: snap.brake,
          tireTemp: snap.tireTempC,
        },
      ];
      return next.length > 50 ? next.slice(next.length - 50) : next;
    });
  }, []);

  // Guided Demo automated tour
  useEffect(() => {
    if (!demoActive) return;
    const steps: Array<{ delay: number; run: () => void }> = [
      { delay: 0, run: () => { setView("garage"); setHint("Guided Demo (1/4): Garage — inspect the 3D Vortex Racing car."); } },
      { delay: 3200, run: () => { setView("circuit"); setSetup((s) => ({ ...s, rearWing: 24, tireCompound: "soft" })); setHint("Guided Demo (2/4): Circuit — high downforce + Soft tires for cornering."); } },
      { delay: 7200, run: () => { setView("windtunnel"); setHint("Guided Demo (3/4): Wind Tunnel — watch airflow streamlines and downforce/drag arrows."); } },
      { delay: 11200, run: () => { setView("strategy"); setHint("Guided Demo (4/4): Strategy — compare 1-stop vs 2-stop race plans."); } },
      { delay: 15000, run: () => { setDemoActive(false); setHint("Guided Demo complete. Try adjusting wings, wetness, or pit stops!"); } },
    ];
    const timers = steps.map((st) => window.setTimeout(st.run, st.delay));
    return () => timers.forEach(clearTimeout);
  }, [demoActive]);

  const navItems: Array<{ id: ViewMode; label: string }> = [
    { id: "garage", label: "Garage" },
    { id: "circuit", label: "Circuit" },
    { id: "windtunnel", label: "Wind Tunnel" },
    { id: "strategy", label: "Strategy" },
  ];

  return (
    <div className="min-h-screen bg-[#0b0d12] text-zinc-100 flex flex-col p-3 gap-3">
      {/* Top Bar */}
      <header className="bg-[#12151e] border border-zinc-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-7 rounded-sm bg-[#e10600]" />
          <div>
            <div className="text-base font-bold tracking-tight text-white">
              APEXLAB <span className="text-xs font-normal text-zinc-400 ml-1.5">Vortex Racing Engineering • Simulated Educational Model</span>
            </div>
          </div>
        </div>

        <nav className="flex items-center gap-1.5">
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => setView(n.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                view === n.id
                  ? "bg-[#e10600] text-white"
                  : "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:border-zinc-600"
              }`}
            >
              {n.label}
            </button>
          ))}
        </nav>

        <button
          onClick={() => setDemoActive((d) => !d)}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
            demoActive
              ? "bg-amber-500 text-black border-amber-400"
              : "bg-zinc-900 text-zinc-100 border-zinc-700 hover:border-[#e10600]"
          }`}
        >
          {demoActive ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {demoActive ? "Stop Demo" : "Guided Demo"}
        </button>
      </header>

      {/* Main 3-Column Race Engineering Layout */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0">
        <div className="lg:col-span-3 min-h-[420px]">
          <CarSetupPanel setup={setup} onChange={setSetup} lastHint={hint} onHint={setHint} />
        </div>

        <div className="lg:col-span-6 flex flex-col min-h-[520px]">
          <div className="flex-1 min-h-[360px]">
            {view === "garage" && <GarageView setup={setup} />}
            {view === "circuit" && <CircuitView setup={setup} onTelemetryTick={handleTelemetryTick} />}
            {view === "windtunnel" && <WindTunnelView setup={setup} />}
            {view === "strategy" && <StrategyView setup={setup} />}
          </div>
          <TelemetryCharts history={history} />
        </div>

        <div className="lg:col-span-3 min-h-[420px]">
          <TelemetryPanel telemetry={telemetry} />
        </div>
      </main>
    </div>
  );
}

export default App;
