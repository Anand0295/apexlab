import {
  Car,
  Compass,
  Flag,
  Play,
  Square,
  StepForward,
  Wind,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import './App.css';
import { SetupPanel } from './components/panels/SetupPanel';
import { TelemetryCharts } from './components/panels/TelemetryCharts';
import { TelemetryPanel } from './components/panels/TelemetryPanel';
import { CircuitView } from './components/views/CircuitView';
import { GarageView } from './components/views/GarageView';
import { StrategyView } from './components/views/StrategyView';
import { WindTunnelView } from './components/views/WindTunnelView';
import {
  BASELINE_SETUP,
  createInitialPhysicsState,
  stepRealTimeCar,
} from './sim/physicsModel';
import type {
  CarPartId,
  CarSetup,
  CircuitCameraMode,
  LiveryId,
  LivePhysicsState,
  TelemetrySample,
  ViewMode,
} from './sim/types';

interface DemoStep {
  title: string;
  caption: string;
  view: ViewMode;
  part?: CarPartId;
  setupPatch?: Partial<CarSetup>;
  windSpeed?: number;
  circuitCam?: CircuitCameraMode;
  simSpeed?: 1 | 2 | 4;
}

const GUIDED_STEPS: DemoStep[] = [
  {
    title: '1/5 · Garage Inspection Bay',
    caption:
      'Explore the AL-26 fictional chassis. Selecting the Front Wing explains how wing angle shifts aerodynamic balance and corner turn-in grip.',
    view: 'garage',
    part: 'frontWing',
    setupPatch: { ...BASELINE_SETUP },
  },
  {
    title: '2/5 · High-Downforce Setup + Soft Tires',
    caption:
      'Raising Front & Rear Wing to 12° and fitting Soft tires trims predicted lap time immediately via higher cornering downforce and grip.',
    view: 'garage',
    part: 'tires',
    setupPatch: { frontWing: 12, rearWing: 12, compound: 'Soft', brakeBalance: 57, trackWetness: 0 },
  },
  {
    title: '3/5 · Circuit Physics at 2x Speed',
    caption:
      'Watch the car brake into hairpins, accelerate onto straights, warm its Soft tires into the 85–105°C window, and stream live ~10 Hz telemetry.',
    view: 'circuit',
    circuitCam: 'chase',
    simSpeed: 2,
  },
  {
    title: '4/5 · Wind Tunnel at 300 km/h',
    caption:
      'Visualize airflow particle acceleration, streamlines, and force arrows scaling with the square of speed (v²).',
    view: 'windtunnel',
    windSpeed: 300,
    simSpeed: 1,
  },
  {
    title: '5/5 · Race Strategy & Optimizer',
    caption:
      'Compare three 1-stop & 2-stop stint plans lap-by-lap or run the Auto-Optimizer across changing weather scenarios.',
    view: 'strategy',
    setupPatch: { ...BASELINE_SETUP },
  },
];

const NAV_TABS: { id: ViewMode; label: string; icon: typeof Car }[] = [
  { id: 'garage', label: 'Garage', icon: Car },
  { id: 'circuit', label: 'Circuit', icon: Compass },
  { id: 'windtunnel', label: 'Wind Tunnel', icon: Wind },
  { id: 'strategy', label: 'Strategy', icon: Flag },
];

export function App() {
  const [view, setView] = useState<ViewMode>('garage');
  const [setup, setSetup] = useState<CarSetup>({ ...BASELINE_SETUP });
  const [livery, setLivery] = useState<LiveryId>('redbull');
  const [selectedPart, setSelectedPart] = useState<CarPartId>('frontWing');

  // Circuit & Wind Tunnel UI state
  const [cameraMode, setCameraMode] = useState<CircuitCameraMode>('chase');
  const [paused, setPaused] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);
  const [windSpeedKmh, setWindSpeedKmh] = useState(240);

  // Guided Demo Tour state
  const [demoActive, setDemoActive] = useState(false);
  const [demoStepIdx, setDemoStepIdx] = useState(0);

  // Physics loop runs outside React state inside physicsRef
  const physicsRef = useRef<LivePhysicsState>(createInitialPhysicsState(BASELINE_SETUP));
  const setupRef = useRef<CarSetup>(setup);
  const liveryRef = useRef<LiveryId>(livery);
  useEffect(() => {
    setupRef.current = setup;
  }, [setup]);
  useEffect(() => {
    liveryRef.current = livery;
  }, [livery]);

  const [telemetrySnap, setTelemetrySnap] = useState<LivePhysicsState>(() =>
    createInitialPhysicsState(BASELINE_SETUP)
  );
  const [history, setHistory] = useState<TelemetrySample[]>([]);

  // Background physics loop when Circuit 3D canvas isn't currently mounted
  useEffect(() => {
    if (view === 'circuit' || paused) return;
    let rafId = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      for (let i = 0; i < simSpeed; i++) {
        stepRealTimeCar(physicsRef.current, dt, setupRef.current, liveryRef.current);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [view, paused, simSpeed]);

  // 10 Hz HUD & Recharts throttled snapshot update (capped at 110 points)
  useEffect(() => {
    const id = window.setInterval(() => {
      const st = physicsRef.current;
      setTelemetrySnap({
        ...st,
        tireTemps: { ...st.tireTemps },
        sectorTimes: [...st.sectorTimes] as [number | null, number | null, number | null],
      });
      setHistory((prev) => {
        const next: TelemetrySample = {
          t: Number(st.simTimeS.toFixed(1)),
          speed: Math.round(st.speedKmh),
          throttle: st.throttlePct,
          brake: st.brakePct,
          flTemp: Number(st.tireTemps.fl.toFixed(1)),
          frTemp: Number(st.tireTemps.fr.toFixed(1)),
          rlTemp: Number(st.tireTemps.rl.toFixed(1)),
          rrTemp: Number(st.tireTemps.rr.toFixed(1)),
        };
        const merged = [...prev, next];
        return merged.length > 110 ? merged.slice(merged.length - 110) : merged;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  const handleRestartLap = () => {
    physicsRef.current = createInitialPhysicsState(setupRef.current);
    setHistory([]);
    setPaused(false);
  };

  // Guided Demo sequencer
  const applyDemoStep = (stepIdx: number) => {
    const step = GUIDED_STEPS[stepIdx];
    if (!step) return;
    setView(step.view);
    if (step.part) setSelectedPart(step.part);
    if (step.setupPatch) setSetup((prev) => ({ ...prev, ...step.setupPatch }));
    if (step.windSpeed !== undefined) setWindSpeedKmh(step.windSpeed);
    if (step.circuitCam) setCameraMode(step.circuitCam);
    if (step.simSpeed) setSimSpeed(step.simSpeed);
    setPaused(false);
  };

  useEffect(() => {
    if (!demoActive) return;
    const timer = window.setTimeout(() => {
      if (demoStepIdx + 1 < GUIDED_STEPS.length) {
        const nextIdx = demoStepIdx + 1;
        setDemoStepIdx(nextIdx);
        applyDemoStep(nextIdx);
      } else {
        setDemoActive(false);
      }
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [demoActive, demoStepIdx]);

  const startDemo = () => {
    setDemoStepIdx(0);
    setDemoActive(true);
    applyDemoStep(0);
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-block">
          <div className="brand-badge">APEXLAB</div>
          <div>
            <h1>ApexLab · Race Engineering Simulator</h1>
            <span className="sim-disclaimer">
              SIMULATED TELEMETRY · FICTIONAL TEAM (APEXLAB RACING AL-26)
            </span>
          </div>
        </div>

        <nav className="view-nav" aria-label="Simulator views">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                className={`nav-tab ${view === tab.id ? 'active' : ''}`}
                onClick={() => {
                  setDemoActive(false);
                  setView(tab.id);
                }}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="header-actions">
          {!demoActive ? (
            <button type="button" className="demo-btn" onClick={startDemo}>
              <Play size={14} />
              Guided Demo
            </button>
          ) : (
            <button
              type="button"
              className="demo-btn running"
              onClick={() => setDemoActive(false)}
            >
              <Square size={13} />
              Stop Demo
            </button>
          )}
        </div>
      </header>

      {demoActive && (
        <div className="demo-banner" role="status">
          <div>
            <strong>{GUIDED_STEPS[demoStepIdx].title}:</strong>{' '}
            <span>{GUIDED_STEPS[demoStepIdx].caption}</span>
          </div>
          <button
            type="button"
            className="chip-btn active"
            onClick={() => {
              if (demoStepIdx + 1 < GUIDED_STEPS.length) {
                const nextIdx = demoStepIdx + 1;
                setDemoStepIdx(nextIdx);
                applyDemoStep(nextIdx);
              } else {
                setDemoActive(false);
              }
            }}
          >
            Next Step <StepForward size={13} />
          </button>
        </div>
      )}

      {/* Persistent 3-column Motorsport Pit-Wall Layout: Setup (Left) | Active View + Graphs (Center) | Telemetry (Right) */}
      <main className="pitwall-grid">
        <SetupPanel
          setup={setup}
          onChange={setSetup}
          livery={livery}
          onLiveryChange={setLivery}
        />

        <div className="center-column">
          {view === 'garage' && (
            <GarageView
              setup={setup}
              livery={livery}
              selectedPart={selectedPart}
              onSelectPart={setSelectedPart}
            />
          )}

          {view === 'circuit' && (
            <CircuitView
              setup={setup}
              livery={livery}
              cameraMode={cameraMode}
              onCameraChange={setCameraMode}
              paused={paused}
              onTogglePause={() => setPaused((p) => !p)}
              onRestart={handleRestartLap}
              simSpeed={simSpeed}
              onSpeedChange={setSimSpeed}
              physicsRef={physicsRef}
            />
          )}

          {view === 'windtunnel' && (
            <WindTunnelView
              setup={setup}
              livery={livery}
              windSpeedKmh={windSpeedKmh}
              onWindSpeedChange={setWindSpeedKmh}
            />
          )}

          {view === 'strategy' && <StrategyView setup={setup} livery={livery} />}

          {/* Live Graphs rendered directly beneath active view */}
          <TelemetryCharts history={history} setup={setup} />
        </div>

        <TelemetryPanel telemetry={telemetrySnap} setup={setup} history={history} />
      </main>
    </div>
  );
}

export default App;
