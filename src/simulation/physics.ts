import * as THREE from "three";
import { WORLD_CIRCUITS, buildCircuitCurve } from "./tracks";
import { CarPartId, CarSetup, StrategyPlan, StrategyResult, TireCompound } from "../types/apexlab";

export const BASELINE_SETUP: CarSetup = {
  circuitId: "silverstone",
  frontWing: 12,
  rearWing: 15,
  suspensionStiffness: 6,
  brakeBalance: 56,
  tirePressure: 22.0,
  trackWetness: 0,
  tireCompound: "medium",
};

export const COMPOUND_SPECS: Record<
  TireCompound,
  {
    label: string;
    color: string;
    baseGrip: number;
    wearPerLap: number;
    optTempMin: number;
    optTempMax: number;
    wetPenalty: number;
  }
> = {
  soft: { label: "Soft (C5)", color: "#ef4444", baseGrip: 1.09, wearPerLap: 4.8, optTempMin: 88, optTempMax: 108, wetPenalty: 0.42 },
  medium: { label: "Medium (C3)", color: "#eab308", baseGrip: 1.02, wearPerLap: 2.8, optTempMin: 85, optTempMax: 105, wetPenalty: 0.45 },
  hard: { label: "Hard (C1)", color: "#e2e8f0", baseGrip: 0.96, wearPerLap: 1.7, optTempMin: 82, optTempMax: 102, wetPenalty: 0.48 },
  intermediate: { label: "Inter", color: "#10b981", baseGrip: 0.94, wearPerLap: 2.5, optTempMin: 68, optTempMax: 92, wetPenalty: 0.14 },
  wet: { label: "Full Wet", color: "#3b82f6", baseGrip: 0.89, wearPerLap: 2.1, optTempMin: 55, optTempMax: 82, wetPenalty: 0.04 },
};

export const PART_EXPLANATIONS: Record<CarPartId, { title: string; summary: string; effect: string }> = {
  frontWing: {
    title: "Front Wing Assembly",
    summary: "Shapes airflow entering the car and generates front-axle downforce for sharp turn-in.",
    effect: "Higher angle increases front grip and corner entry speed, while adding drag on straights.",
  },
  rearWing: {
    title: "Rear Wing & DRS Plane",
    summary: "Produces high rear downforce to keep the rear axle planted under acceleration and fast corners.",
    effect: "Higher angle stabilizes the rear in corners but creates the largest drag penalty on top speed.",
  },
  floor: {
    title: "Venturi Underfloor",
    summary: "Accelerates air beneath the chassis using ground-effect tunnels to create efficient suction.",
    effect: "Delivers high downforce with much lower drag than wings; sensitive to suspension ride height.",
  },
  sidepods: {
    title: "Cooling Sidepods",
    summary: "Channel ambient air to radiators and guide clean airflow around the rear bodywork.",
    effect: "Keep power-unit and brake temperatures controlled while minimizing wake turbulence.",
  },
  suspension: {
    title: "Pushrod Suspension",
    summary: "Controls chassis roll, pitch under braking, and how well tires follow track bumps.",
    effect: "Stiffer settings sharpen response on smooth asphalt; softer settings help in rain and over kerbs.",
  },
  brakes: {
    title: "Carbon-Ceramic Brakes",
    summary: "Converts kinetic energy into heat at up to 5G deceleration into heavy hairpins.",
    effect: "Setting front brake balance too high (>62%) risks locking the front tires under heavy braking.",
  },
  tires: {
    title: "Pirelli-Style Spec Tires",
    summary: "The only contact patch with the track. Grip depends on compound, wear, temperature, and water.",
    effect: "Softer compounds grip harder but wear faster; slicks lose grip sharply when track wetness rises.",
  },
};

export function computeAero(setup: CarSetup, speedKmh: number) {
  const v = Math.max(0, speedKmh) / 3.6; // m/s
  const q = 0.5 * 1.225 * v * v;
  const frontCl = 0.95 + setup.frontWing * 0.045;
  const rearCl = 1.15 + setup.rearWing * 0.052;
  const floorCl = 1.35 + (setup.suspensionStiffness - 5) * 0.025;
  const totalCl = frontCl + rearCl + floorCl;
  const totalCd = 0.72 + setup.frontWing * 0.013 + setup.rearWing * 0.022;

  const downforceN = q * totalCl * 1.5;
  const dragN = q * totalCd * 1.5;
  const aeroBalancePct = (frontCl / Math.max(0.1, frontCl + rearCl)) * 100;
  return { downforceN, dragN, aeroBalancePct, totalCl, totalCd };
}

export function computeTireGrip(setup: CarSetup, tireTempC: number, wearPct: number): number {
  const spec = COMPOUND_SPECS[setup.tireCompound];
  const wearFactor = 1.0 - (Math.min(100, wearPct) / 100) * 0.24;

  // Temperature window penalty
  let tempFactor = 1.0;
  if (tireTempC < spec.optTempMin) {
    tempFactor = Math.max(0.75, 1.0 - (spec.optTempMin - tireTempC) * 0.008);
  } else if (tireTempC > spec.optTempMax) {
    tempFactor = Math.max(0.72, 1.0 - (tireTempC - spec.optTempMax) * 0.01);
  }

  // Pressure window (ideal ~22 psi)
  const pressureFactor = Math.max(0.9, 1.0 - Math.abs(setup.tirePressure - 22.0) * 0.015);

  // Rain penalty (slicks lose massive grip)
  const wetRatio = setup.trackWetness / 100;
  const rainFactor = 1.0 - wetRatio * spec.wetPenalty;

  return spec.baseGrip * wearFactor * tempFactor * pressureFactor * rainFactor;
}

export function computeSetupSummary(setup: CarSetup, fuelKg = 45) {
  const aero250 = computeAero(setup, 250);
  const grip = computeTireGrip(setup, 92, 10);
  const fuelPenaltySec = (fuelKg / 100) * 1.85;
  const frontLockRisk = setup.brakeBalance > 62;
  const lockPenalty = frontLockRisk ? (setup.brakeBalance - 62) * 0.28 : 0;

  // Straight speed vs cornering balance scaled to selected World Circuit
  const circuit = WORLD_CIRCUITS.find((c) => c.id === setup.circuitId) ?? WORLD_CIRCUITS[0];
  const topSpeedKmh = 338 - setup.rearWing * 1.25 - setup.frontWing * 0.55 - fuelKg * 0.06;
  const cornerIndex = (aero250.totalCl * 0.45 + grip * 2.2) / 3.2;
  const predictedLapSec =
    circuit.baseLapSec - (cornerIndex - 1.0) * 4.6 + (338 - topSpeedKmh) * 0.08 + fuelPenaltySec + lockPenalty;

  return {
    predictedLapSec,
    topSpeedKmh,
    downforce250N: aero250.downforceN,
    drag250N: aero250.dragN,
    aeroBalancePct: aero250.aeroBalancePct,
    frontLockRisk,
  };
}

export function formatLapTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem < 10 ? "0" : ""}${rem.toFixed(3)}`;
}

export const TRACK_CURVE = buildCircuitCurve("silverstone");

export function getTrackCurvatureForCurve(curve: THREE.CatmullRomCurve3, u: number): number {
  const eps = 0.012;
  const t0 = curve.getTangentAt((u - eps + 1) % 1);
  const t1 = curve.getTangentAt((u + eps) % 1);
  return t0.angleTo(t1);
}

export function getTrackCurvature(u: number): number {
  return getTrackCurvatureForCurve(TRACK_CURVE, u);
}

export function simulateStrategy(
  plan: StrategyPlan,
  baseSetup: CarSetup,
  raceLaps: number,
  rainStartLap: number | null,
  rainIntensity: number
): StrategyResult {
  let total = 0;
  const lapTimes: number[] = [];
  let wear = 0;
  let currentCompound: TireCompound = plan.stint1;

  for (let lap = 1; lap <= raceLaps; lap++) {
    let pitCost = 0;
    if (lap === plan.pit1Lap) {
      currentCompound = plan.stint2;
      wear = 0;
      pitCost = 21.5;
    } else if (plan.pit2Lap && lap === plan.pit2Lap) {
      currentCompound = plan.stint3;
      wear = 0;
      pitCost = 21.5;
    }

    const wetness = rainStartLap !== null && lap >= rainStartLap ? rainIntensity : baseSetup.trackWetness;
    const fuelKg = Math.max(2, ((raceLaps - lap) / raceLaps) * 100);
    const lapSetup: CarSetup = { ...baseSetup, tireCompound: currentCompound, trackWetness: wetness };
    const summary = computeSetupSummary(lapSetup, fuelKg);

    const spec = COMPOUND_SPECS[currentCompound];
    wear = Math.min(95, wear + spec.wearPerLap * (1 + wetness * 0.002));
    const wearTimePenalty = (wear / 100) * 2.9;

    const lapSec = summary.predictedLapSec + wearTimePenalty + pitCost;
    total += lapSec;
    lapTimes.push(Number(lapSec.toFixed(3)));
  }

  return {
    id: plan.id,
    name: plan.name,
    totalTimeSec: Number(total.toFixed(2)),
    lapTimes,
    cumulativeGaps: [],
    isFastest: false,
  };
}

export function optimizeStrategies(
  baseSetup: CarSetup,
  raceLaps: number,
  rainStartLap: number | null,
  rainIntensity: number
): StrategyPlan {
  const dryPool: TireCompound[] = ["soft", "medium", "hard"];
  const allPool: TireCompound[] = rainStartLap !== null ? ["soft", "medium", "intermediate", "wet"] : dryPool;

  let bestPlan: StrategyPlan = {
    id: "opt",
    name: "Optimized Plan",
    stint1: "soft",
    pit1Lap: Math.floor(raceLaps * 0.45),
    stint2: "hard",
    pit2Lap: null,
    stint3: "medium",
  };
  let bestTime = Infinity;

  // Search 1-stop
  for (const s1 of dryPool) {
    for (const s2 of allPool) {
      if (s1 === s2 && rainStartLap === null) continue;
      for (let p1 = Math.max(4, Math.floor(raceLaps * 0.25)); p1 <= Math.floor(raceLaps * 0.72); p1 += 3) {
        const cand: StrategyPlan = { id: "opt", name: "Optimized", stint1: s1, pit1Lap: p1, stint2: s2, pit2Lap: null, stint3: s2 };
        const res = simulateStrategy(cand, baseSetup, raceLaps, rainStartLap, rainIntensity);
        if (res.totalTimeSec < bestTime) {
          bestTime = res.totalTimeSec;
          bestPlan = cand;
        }
      }
    }
  }

  // Search 2-stop
  for (const s1 of ["soft", "medium"] as TireCompound[]) {
    for (const s2 of allPool) {
      for (const s3 of allPool) {
        const p1 = Math.floor(raceLaps * 0.3);
        const p2 = Math.floor(raceLaps * 0.65);
        const cand: StrategyPlan = { id: "opt", name: "Optimized (2-Stop)", stint1: s1, pit1Lap: p1, stint2: s2, pit2Lap: p2, stint3: s3 };
        const res = simulateStrategy(cand, baseSetup, raceLaps, rainStartLap, rainIntensity);
        if (res.totalTimeSec < bestTime) {
          bestTime = res.totalTimeSec;
          bestPlan = cand;
        }
      }
    }
  }

  return bestPlan;
}
