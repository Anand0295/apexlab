export type ViewMode = 'garage' | 'circuit' | 'windtunnel' | 'strategy';

export type TireCompound = 'Soft' | 'Medium' | 'Hard' | 'Intermediate' | 'Wet';

export type LiveryId = 'redbull' | 'mercedes' | 'mclaren' | 'williams';

export type CarPartId =
  | 'frontWing'
  | 'rearWing'
  | 'floor'
  | 'sidepods'
  | 'suspension'
  | 'brakes'
  | 'tires';

export type CircuitCameraMode = 'chase' | 'heli' | 'trackside' | 'onboard';

export type TunnelCameraMode = 'quarter' | 'side' | 'rear' | 'top';

export type WeatherScenario = 'dry' | 'dry-to-rain' | 'wet-to-dry';

export interface CarSetup {
  frontWing: number; // deg: 1..15
  rearWing: number; // deg: 1..15
  suspensionStiffness: number; // 1..10 scale
  brakeBalance: number; // % Front: 50..65
  tirePressure: number; // psi: 19..25
  trackWetness: number; // %: 0..100
  compound: TireCompound;
}

export interface AeroReadout {
  clA: number;
  cdA: number;
  downforceN: number;
  dragN: number;
  frontDownforceN: number;
  rearDownforceN: number;
  aeroBalancePct: number;
  ldRatio: number;
}

export interface LapPrediction {
  lapTimeS: number;
  sectorTimes: [number, number, number];
  vmaxKmh: number;
  cornerAvgKmh: number;
  aeroBalancePct: number;
  lockupRisk: boolean;
  baselineDeltaS: number;
  explanation: string[];
}

export interface TireTemps {
  fl: number;
  fr: number;
  rl: number;
  rr: number;
}

export interface LivePhysicsState {
  u: number; // normalized lap distance 0..1
  speedMs: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  throttlePct: number;
  brakePct: number;
  lonG: number;
  latG: number;
  pitchRad: number;
  rollRad: number;
  steerRad: number;
  drsActive: boolean;
  frontLockup: boolean;
  tireTemps: TireTemps;
  tireWearPct: number; // 0 = fresh, 100 = worn
  fuelKg: number;
  lapNumber: number;
  lapElapsedS: number;
  sectorElapsedS: number;
  currentSector: 1 | 2 | 3;
  sectorTimes: [number | null, number | null, number | null];
  lastLapS: number | null;
  bestLapS: number | null;
  simTimeS: number;
  inPitLane?: boolean;
  pitPhase?: 'track' | 'entry' | 'box' | 'exit';
  pitBoxTimerS?: number;
  pitStopCount?: number;
  pitRequested?: boolean;
}

export interface TelemetrySample {
  t: number; // s
  speed: number; // km/h
  throttle: number; // %
  brake: number; // %
  flTemp: number;
  frTemp: number;
  rlTemp: number;
  rrTemp: number;
}

export interface TeamSpec {
  id: LiveryId;
  name: string;
  shortName: string;
  accent: string;
  floorClMult: number;
  wingClMult: number;
  dragMult: number;
  powerKw: number;
  mechGripMult: number;
  wearMult: number;
  brakeMult: number;
  summary: string;
}

export interface StrategyPlan {
  id: 'A' | 'B' | 'C';
  name: string;
  stops: 1 | 2;
  startCompound: TireCompound;
  stint2Compound: TireCompound;
  stint3Compound: TireCompound;
  pitLap1: number;
  pitLap2: number;
}

export interface StrategyLapPoint {
  lap: number;
  lapTimeS: number;
  cumTimeS: number;
  compound: TireCompound;
  wetnessPct: number;
  pitted: boolean;
}

export interface StrategyResult {
  id: 'A' | 'B' | 'C';
  name: string;
  totalTimeS: number;
  avgLapS: number;
  laps: StrategyLapPoint[];
  isFastest: boolean;
  gapToFastestS: number;
}
