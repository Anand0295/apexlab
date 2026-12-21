export type ViewMode = "garage" | "circuit" | "windtunnel" | "strategy";

export type TireCompound = "soft" | "medium" | "hard" | "intermediate" | "wet";

export type CarPartId =
  | "frontWing"
  | "rearWing"
  | "floor"
  | "sidepods"
  | "suspension"
  | "brakes"
  | "tires";

export interface CarSetup {
  circuitId: string;
  frontWing: number; // 0..25 deg
  rearWing: number; // 0..30 deg
  suspensionStiffness: number; // 1..10
  brakeBalance: number; // 48..66 % front
  tirePressure: number; // 18..26 psi
  trackWetness: number; // 0..100 %
  tireCompound: TireCompound;
}

export interface TelemetrySnapshot {
  speedKmh: number;
  rpm: number;
  gear: number;
  throttle: number; // 0..100
  brake: number; // 0..100
  accelG: number;
  tireTempC: number;
  tireWearPct: number;
  fuelKg: number;
  lap: number;
  sector1: number;
  sector2: number;
  sector3: number;
  currentLapTime: number;
  lastLapTime: number;
  downforceN: number;
  dragN: number;
  aeroBalancePct: number;
  frontLockRisk: boolean;
}

export interface ChartPoint {
  t: number;
  speed: number;
  throttle: number;
  brake: number;
  tireTemp: number;
}

export interface StrategyPlan {
  id: string;
  name: string;
  stint1: TireCompound;
  pit1Lap: number;
  stint2: TireCompound;
  pit2Lap: number | null;
  stint3: TireCompound;
}

export interface StrategyResult {
  id: string;
  name: string;
  totalTimeSec: number;
  lapTimes: number[];
  cumulativeGaps: number[];
  isFastest: boolean;
}
