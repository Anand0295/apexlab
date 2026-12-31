import { TRACK_LENGTH_M, TRACK_SAMPLES, sampleTrackAt } from './track';
import type {
  AeroReadout,
  CarSetup,
  LapPrediction,
  LiveryId,
  LivePhysicsState,
  StrategyLapPoint,
  StrategyPlan,
  StrategyResult,
  TeamSpec,
  TireCompound,
  WeatherScenario,
} from './types';

export const TEAM_SPECS: Record<LiveryId, TeamSpec> = {
  redbull: {
    id: 'redbull',
    name: 'Red Bull RB-26 Spec',
    shortName: 'Red Bull',
    accent: '#ef4444',
    floorClMult: 1.055,
    wingClMult: 1.02,
    dragMult: 0.968,
    powerKw: 652,
    mechGripMult: 1.008,
    wearMult: 1.02,
    brakeMult: 1.01,
    summary: 'Peak Venturi floor efficiency & high-speed cornering stability.',
  },
  mercedes: {
    id: 'mercedes',
    name: 'Mercedes-AMG W-26 Spec',
    shortName: 'Mercedes',
    accent: '#14b8a6',
    floorClMult: 1.01,
    wingClMult: 1.01,
    dragMult: 1.012,
    powerKw: 646,
    mechGripMult: 1.026,
    wearMult: 0.90,
    brakeMult: 1.025,
    summary: 'Superior mechanical compliance, braking bite & longest tyre life (-10% wear).',
  },
  mclaren: {
    id: 'mclaren',
    name: 'McLaren MCL-26 Spec',
    shortName: 'McLaren',
    accent: '#f97316',
    floorClMult: 1.035,
    wingClMult: 1.048,
    dragMult: 0.992,
    powerKw: 649,
    mechGripMult: 1.02,
    wearMult: 0.95,
    brakeMult: 1.012,
    summary: 'Highest wing downforce density & balanced rotation through slow/medium corners.',
  },
  williams: {
    id: 'williams',
    name: 'Williams FW-26 Spec',
    shortName: 'Williams',
    accent: '#3b82f6',
    floorClMult: 0.955,
    wingClMult: 0.94,
    dragMult: 0.910,
    powerKw: 645,
    mechGripMult: 0.985,
    wearMult: 1.06,
    brakeMult: 0.99,
    summary: 'Slippery low-drag aero envelope delivering maximum straight-line Vmax.',
  },
};

export const AIR_DENSITY = 1.225; // kg/m^3
export const DRY_CAR_MASS_KG = 798;
export const BASELINE_FUEL_KG = 55;
export const GRAVITY = 9.81;

export interface CompoundSpec {
  name: TireCompound;
  baseMu: number;
  wearPerLap: number;
  optTempMin: number;
  optTempMax: number;
  wetGripFactor: number; // how well it holds grip at 100% wetness
  dryOverheatRate: number;
  color: string;
  description: string;
}

export const COMPOUND_SPECS: Record<TireCompound, CompoundSpec> = {
  Soft: {
    name: 'Soft',
    baseMu: 1.76,
    wearPerLap: 4.8,
    optTempMin: 85,
    optTempMax: 105,
    wetGripFactor: 0.44,
    dryOverheatRate: 1.15,
    color: '#ef4444',
    description: 'Maximum peak grip for qualifying or short attack stints, wears fastest.',
  },
  Medium: {
    name: 'Medium',
    baseMu: 1.65,
    wearPerLap: 2.9,
    optTempMin: 90,
    optTempMax: 110,
    wetGripFactor: 0.43,
    dryOverheatRate: 1.0,
    color: '#facc15',
    description: 'Balanced grip and durability — the versatile race baseline compound.',
  },
  Hard: {
    name: 'Hard',
    baseMu: 1.54,
    wearPerLap: 1.75,
    optTempMin: 95,
    optTempMax: 115,
    wetGripFactor: 0.42,
    dryOverheatRate: 0.86,
    color: '#f1f5f9',
    description: 'Longest stint life and higher heat tolerance, takes longer to warm up.',
  },
  Intermediate: {
    name: 'Intermediate',
    baseMu: 1.46,
    wearPerLap: 2.5,
    optTempMin: 65,
    optTempMax: 85,
    wetGripFactor: 0.86,
    dryOverheatRate: 1.65,
    color: '#22c55e',
    description: 'Grooved tread clears damp spray effectively; overheats rapidly on dry asphalt.',
  },
  Wet: {
    name: 'Wet',
    baseMu: 1.38,
    wearPerLap: 2.2,
    optTempMin: 45,
    optTempMax: 65,
    wetGripFactor: 0.96,
    dryOverheatRate: 2.1,
    color: '#38bdf8',
    description: 'Deep rain channels prevent aquaplaning in heavy rain; blistered on dry tracks.',
  },
};

export const BASELINE_SETUP: CarSetup = {
  frontWing: 8,
  rearWing: 8,
  suspensionStiffness: 6,
  brakeBalance: 56,
  tirePressure: 22.0,
  trackWetness: 0,
  compound: 'Medium',
};

/**
 * Simulation Rules 1 & 2:
 * - More front/rear wing adds downforce (ClA) and drag (CdA).
 * - Downforce and drag scale with the square of speed (0.5 * rho * C * v^2).
 */
export function computeAeroForces(
  setup: CarSetup,
  speedKmh: number,
  livery: LiveryId = 'redbull'
): AeroReadout {
  const v = Math.max(0, speedKmh) / 3.6;
  const q = 0.5 * AIR_DENSITY * v * v;
  const team = TEAM_SPECS[livery];

  // Venturi floor provides ~52% of base downforce, modified by chassis floor efficiency & suspension stiffness
  const floorClA = (1.95 + (setup.suspensionStiffness - 5) * 0.04) * team.floorClMult;
  const frontClA = (0.65 + setup.frontWing * 0.075) * team.wingClMult;
  const rearClA = (0.72 + setup.rearWing * 0.088) * team.wingClMult;
  const clA = floorClA + frontClA + rearClA;

  // Base chassis drag + induced wing drag scaled by team aero efficiency
  const cdA = (0.72 + setup.frontWing * 0.02 + setup.rearWing * 0.036) * team.dragMult;

  const frontLoadBias = (frontClA + floorClA * 0.44) / Math.max(clA, 0.01);
  const downforceN = q * clA;
  const dragN = q * cdA;

  return {
    clA,
    cdA,
    downforceN,
    dragN,
    frontDownforceN: downforceN * frontLoadBias,
    rearDownforceN: downforceN * (1 - frontLoadBias),
    aeroBalancePct: frontLoadBias * 100,
    ldRatio: clA / Math.max(cdA, 0.01),
  };
}

/**
 * Simulation Rules 3, 4, 7:
 * - Softer tires have higher base grip and wear faster.
 * - Tires lose grip outside their temperature window.
 * - Rain reduces grip, most severely on slicks.
 */
export function computeTireGrip(
  setup: CarSetup,
  avgTempC: number,
  wearPct: number,
  wetnessOverride?: number,
  livery: LiveryId = 'redbull'
): { muEff: number; tempPenalty: number; rainFactor: number; wearPenalty: number } {
  const spec = COMPOUND_SPECS[setup.compound];
  const team = TEAM_SPECS[livery];
  const wetness = Math.max(0, Math.min(100, wetnessOverride ?? setup.trackWetness)) / 100;

  // Pressure effect: optimum around 22.0 psi
  const pressurePenalty = 1 - Math.min(0.06, Math.abs(setup.tirePressure - 22.0) * 0.012);

  // Rule 4: temperature window check
  let tempPenalty = 1.0;
  if (avgTempC < spec.optTempMin) {
    tempPenalty = Math.max(0.76, 1 - (spec.optTempMin - avgTempC) * 0.0045);
  } else if (avgTempC > spec.optTempMax) {
    tempPenalty = Math.max(0.72, 1 - (avgTempC - spec.optTempMax) * 0.0055);
  }

  // Rule 7: Rain grip loss (slicks fall off steeply above 15% water)
  const rainFactor =
    spec.name === 'Wet'
      ? 0.9 + wetness * 0.08
      : spec.name === 'Intermediate'
      ? 0.98 - Math.pow(Math.max(0, wetness - 0.6), 1.4) * 0.35
      : 1 - Math.pow(wetness, 0.85) * (1 - spec.wetGripFactor);

  // Progressive tire wear cliff past 65%
  const wearFrac = Math.max(0, Math.min(100, wearPct)) / 100;
  const wearPenalty = 1 - wearFrac * 0.11 - Math.max(0, wearFrac - 0.65) * 0.25;

  const muEff = spec.baseMu * team.mechGripMult * pressurePenalty * tempPenalty * rainFactor * wearPenalty;
  return { muEff, tempPenalty, rainFactor, wearPenalty };
}

/**
 * Computes maximum achievable speed profile & single-lap time on the ApexLab circuit
 * using the exact forward/backward physics integrator so Setup and Circuit telemetry always agree.
 */
export function predictSetupLapTime(
  setup: CarSetup,
  fuelKg = BASELINE_FUEL_KG,
  avgTempC?: number,
  wearPct = 8,
  skipBaselineCompare = false,
  livery: LiveryId = 'redbull'
): LapPrediction {
  const n = TRACK_SAMPLES.length;
  const ds = TRACK_LENGTH_M / n;
  const mass = DRY_CAR_MASS_KG + fuelKg;
  const team = TEAM_SPECS[livery];
  const aero = computeAeroForces(setup, 200, livery);
  const spec = COMPOUND_SPECS[setup.compound];
  const nominalTemp =
    avgTempC ??
    (spec.optTempMin + spec.optTempMax) * 0.5 +
      (setup.tirePressure - 22) * 2.2 -
      setup.trackWetness * 0.22;

  const { muEff } = computeTireGrip(setup, nominalTemp, wearPct, undefined, livery);

  // Suspension balance & stability factor
  const aeroDiff = Math.abs(aero.aeroBalancePct - 45.5);
  const suspPenalty = 1 - Math.max(0, Math.abs(setup.suspensionStiffness - 6.5) - 1.5) * 0.008;
  const balanceFactor = Math.max(0.91, 1 - aeroDiff * 0.004) * suspPenalty;

  // Rule 6: Excessive front brake bias causes front lockup under heavy braking
  const lockupRisk = setup.brakeBalance > 59.5;
  const brakeEfficiency = (lockupRisk
    ? Math.max(0.76, 1 - (setup.brakeBalance - 59.5) * 0.042)
    : 1 - Math.max(0, 54 - setup.brakeBalance) * 0.012) * team.brakeMult;

  // 1) Steady-state cornering limit at each track node (includes downforce = 0.5*rho*ClA*v^2)
  const vMaxCorner = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.max(TRACK_SAMPLES[i].absCurvature, 0.00018);
    // m*v^2*k = muEff * (m*g + 0.5*rho*ClA*v^2) -> v^2*(m*k - 0.5*rho*muEff*ClA) = muEff*m*g
    const denom = mass * k - 0.5 * AIR_DENSITY * muEff * balanceFactor * aero.clA;
    const vSq = denom > 0.2 ? (muEff * balanceFactor * mass * GRAVITY) / denom : 108 * 108;
    vMaxCorner[i] = Math.min(108, Math.max(19, Math.sqrt(Math.max(320, vSq))));
  }

  // 2) Forward acceleration pass (hybrid power limited by traction and drag)
  const vForward = new Float64Array(vMaxCorner);
  const enginePowerW = team.powerKw * 1000;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const v = Math.max(16, vForward[i]);
      const df = 0.5 * AIR_DENSITY * aero.clA * v * v;
      const drag = 0.5 * AIR_DENSITY * aero.cdA * v * v;
      const maxTractionF = muEff * (mass * GRAVITY + df) * 0.92;
      const wheelForce = Math.min(enginePowerW / v, maxTractionF);
      const ax = (wheelForce - drag) / mass;
      const vNext = Math.sqrt(Math.max(100, v * v + 2 * ax * ds));
      if (vNext < vForward[next]) vForward[next] = vNext;
    }
  }

  // 3) Backward braking pass (limited by brake efficiency & lockup risk + aero downforce)
  const vProfile = new Float64Array(vForward);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const prev = (i - 1 + n) % n;
      const v = Math.max(16, vProfile[i]);
      const df = 0.5 * AIR_DENSITY * aero.clA * v * v;
      const drag = 0.5 * AIR_DENSITY * aero.cdA * v * v;
      const maxBrakeDecel = (muEff * brakeEfficiency * (mass * GRAVITY + df) * 1.15 + drag) / mass;
      const vPrevMax = Math.sqrt(v * v + 2 * maxBrakeDecel * ds);
      if (vPrevMax < vProfile[prev]) vProfile[prev] = vPrevMax;
    }
  }

  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let vmax = 0;
  let cornerSum = 0;
  let cornerCnt = 0;

  for (let i = 0; i < n; i++) {
    const dt = ds / vProfile[i];
    const kmh = vProfile[i] * 3.6;
    if (kmh > vmax) vmax = kmh;
    if (TRACK_SAMPLES[i].absCurvature > 0.0045) {
      cornerSum += kmh;
      cornerCnt++;
    }
    if (TRACK_SAMPLES[i].sector === 1) s1 += dt;
    else if (TRACK_SAMPLES[i].sector === 2) s2 += dt;
    else s3 += dt;
  }

  const lapTimeS = s1 + s2 + s3;
  let baselineDeltaS = 0;
  if (!skipBaselineCompare) {
    const base = predictSetupLapTime(BASELINE_SETUP, BASELINE_FUEL_KG, undefined, 8, true, livery);
    baselineDeltaS = lapTimeS - base.lapTimeS;
  }

  const explanation: string[] = [];
  if (setup.frontWing + setup.rearWing > BASELINE_SETUP.frontWing + BASELINE_SETUP.rearWing + 2) {
    explanation.push('Higher wing angles boost corner speed with downforce (v²), but extra drag lowers straight-line Vmax.');
  } else if (setup.frontWing + setup.rearWing < BASELINE_SETUP.frontWing + BASELINE_SETUP.rearWing - 2) {
    explanation.push('Low drag setup raises straight-line speed, at the cost of lower cornering grip.');
  } else {
    explanation.push('Wing angles keep aero drag and cornering downforce balanced for the 5.24 km circuit.');
  }
  if (lockupRisk) {
    explanation.push('Front brake balance above 59.5% locks the front tires in heavy braking zones, lengthening braking distance.');
  }
  if (setup.trackWetness > 20 && (setup.compound === 'Soft' || setup.compound === 'Medium' || setup.compound === 'Hard')) {
    explanation.push('Slick tires lose grip sharply on a wet track — switch to Intermediate or Wet tires for water clearance.');
  } else if (setup.trackWetness < 10 && (setup.compound === 'Intermediate' || setup.compound === 'Wet')) {
    explanation.push('Treaded rain tires overheat and squirm on a dry track, costing grip and lap time.');
  }
  if (explanation.length < 2) {
    explanation.push(`${setup.compound} tires operate best inside ${spec.optTempMin}–${spec.optTempMax}°C with lighter fuel loads.`);
  }

  return {
    lapTimeS,
    sectorTimes: [s1, s2, s3],
    vmaxKmh: vmax,
    cornerAvgKmh: cornerCnt ? cornerSum / cornerCnt : vmax * 0.55,
    aeroBalancePct: aero.aeroBalancePct,
    lockupRisk,
    baselineDeltaS,
    explanation,
  };
}

export function createInitialPhysicsState(setup: CarSetup, fuelKg = BASELINE_FUEL_KG): LivePhysicsState {
  const spec = COMPOUND_SPECS[setup.compound];
  const initTemp = (spec.optTempMin + spec.optTempMax) * 0.5 - setup.trackWetness * 0.16;
  return {
    u: 0,
    speedMs: 65,
    speedKmh: 234,
    rpm: 10800,
    gear: 6,
    throttlePct: 100,
    brakePct: 0,
    lonG: 0.4,
    latG: 0,
    pitchRad: 0,
    rollRad: 0,
    steerRad: 0,
    drsActive: false,
    frontLockup: false,
    tireTemps: { fl: initTemp, fr: initTemp, rl: initTemp + 1, rr: initTemp + 1 },
    tireWearPct: 4,
    fuelKg,
    lapNumber: 1,
    lapElapsedS: 0,
    sectorElapsedS: 0,
    currentSector: 1,
    sectorTimes: [null, null, null],
    lastLapS: null,
    bestLapS: null,
    simTimeS: 0,
    inPitLane: false,
    pitPhase: 'track',
    pitBoxTimerS: 0,
    pitStopCount: 0,
    pitRequested: false,
  };
}

function mapSpeedToGearRpm(speedKmh: number): { gear: number; rpm: number } {
  const shiftPoints = [0, 88, 128, 168, 208, 245, 278, 308, 360];
  let gear = 1;
  for (let g = 1; g <= 8; g++) {
    if (speedKmh >= shiftPoints[g - 1]) gear = g;
  }
  const low = shiftPoints[gear - 1];
  const high = shiftPoints[gear];
  const frac = Math.max(0, Math.min(1, (speedKmh - low) / Math.max(20, high - low)));
  const rpm = Math.round(7800 + frac * 4900);
  return { gear, rpm };
}

/**
 * Single real-time 60 FPS vehicle dynamics step executed outside React state.
 */
export function stepRealTimeCar(
  st: LivePhysicsState,
  dt: number,
  setup: CarSetup,
  livery: LiveryId = 'redbull'
): void {
  const clampedDt = Math.min(dt, 0.06);
  if (clampedDt <= 0) return;

  const spec = COMPOUND_SPECS[setup.compound];
  const team = TEAM_SPECS[livery];
  const avgTemp = (st.tireTemps.fl + st.tireTemps.fr + st.tireTemps.rl + st.tireTemps.rr) * 0.25;
  const { muEff } = computeTireGrip(setup, avgTemp, st.tireWearPct, undefined, livery);
  const aero = computeAeroForces(setup, st.speedKmh, livery);
  const currentSample = sampleTrackAt(st.u);
  const drsActive =
    !st.inPitLane &&
    currentSample.absCurvature < 0.00085 &&
    st.speedKmh > 250 &&
    setup.trackWetness < 15 &&
    (st.u < 0.16 || (st.u > 0.56 && st.u < 0.69));
  const effCdA = drsActive ? aero.cdA * 0.84 : aero.cdA;
  const effDragN = 0.5 * AIR_DENSITY * effCdA * st.speedMs * st.speedMs;
  const mass = DRY_CAR_MASS_KG + st.fuelKg;

  const aeroDiff = Math.abs(aero.aeroBalancePct - 45.5);
  const suspPenalty = 1 - Math.max(0, Math.abs(setup.suspensionStiffness - 6.5) - 1.5) * 0.008;
  const balanceFactor = Math.max(0.91, 1 - aeroDiff * 0.004) * suspPenalty;

  const lockupRisk = setup.brakeBalance > 59.5;
  const brakeEfficiency = (lockupRisk
    ? Math.max(0.76, 1 - (setup.brakeBalance - 59.5) * 0.042)
    : 1 - Math.max(0, 54 - setup.brakeBalance) * 0.012) * team.brakeMult;

  // Automatic or manual pit stop trigger on main straight entry (u in 0.915..0.94)
  if (!st.inPitLane && (st.pitRequested || st.tireWearPct > 68) && st.u >= 0.915 && st.u <= 0.945) {
    st.inPitLane = true;
    st.pitPhase = 'entry';
    st.pitBoxTimerS = 0;
    st.pitRequested = false;
  }

  // Handle Pit Lane Limiters & Constructor Pit Box Stop
  if (st.inPitLane) {
    const pitTargetMs = 22.2; // 80 km/h FIA pit limiter
    const inBoxZone = st.u >= 0.015 && st.u <= 0.032;
    if (st.pitPhase === 'entry' && inBoxZone) {
      st.pitPhase = 'box';
      st.pitBoxTimerS = 2.4;
    }
    if (st.pitPhase === 'box') {
      st.speedMs = 0;
      st.speedKmh = 0;
      st.throttlePct = 0;
      st.brakePct = 100;
      st.gear = 1;
      st.rpm = 4200;
      st.lonG = 0;
      st.latG = 0;
      st.drsActive = false;
      st.pitBoxTimerS = Math.max(0, (st.pitBoxTimerS ?? 0) - clampedDt);
      if ((st.pitBoxTimerS ?? 0) <= 0.01) {
        st.tireWearPct = 0;
        st.fuelKg = Math.min(85, st.fuelKg + 18);
        st.pitStopCount = (st.pitStopCount ?? 0) + 1;
        st.pitPhase = 'exit';
      }
      st.lapElapsedS += clampedDt;
      st.sectorElapsedS += clampedDt;
      st.simTimeS += clampedDt;
      return;
    }
    if (st.pitPhase === 'exit' && st.u > 0.088 && st.u < 0.25) {
      st.inPitLane = false;
      st.pitPhase = 'track';
    }
    const diff = pitTargetMs - st.speedMs;
    st.speedMs = Math.max(8, Math.min(pitTargetMs + 2, st.speedMs + Math.sign(diff) * Math.min(Math.abs(diff), 26 * clampedDt)));
    st.speedKmh = st.speedMs * 3.6;
    const { gear, rpm } = mapSpeedToGearRpm(st.speedKmh);
    st.gear = gear;
    st.rpm = rpm;
    st.throttlePct = diff > 0.2 ? 32 : 0;
    st.brakePct = diff < -0.5 ? 55 : 0;
    st.lonG = diff * 0.1;
    st.latG = 0;
    st.drsActive = false;
    const lapProg = (st.speedMs * clampedDt) / TRACK_LENGTH_M;
    const prevU = st.u;
    st.u = (st.u + lapProg) % 1;
    st.lapElapsedS += clampedDt;
    st.sectorElapsedS += clampedDt;
    st.simTimeS += clampedDt;
    if (prevU > 0.85 && st.u < 0.15) {
      st.lastLapS = st.lapElapsedS;
      if (st.bestLapS === null || st.lapElapsedS < st.bestLapS) st.bestLapS = st.lapElapsedS;
      st.lapElapsedS = 0;
      st.lapNumber += 1;
    }
    return;
  }

  // Look ahead along the next 220m of track to compute safe corner-entry target speed
  let targetLimitMs = 108;
  let maxLookCurv = currentSample.absCurvature;
  const lookHorizonM = 210;
  const steps = 16;

  for (let i = 0; i <= steps; i++) {
    const distM = (i / steps) * lookHorizonM;
    const ahead = sampleTrackAt(st.u + distM / TRACK_LENGTH_M);
    const k = Math.max(ahead.absCurvature, 0.00018);
    if (k > maxLookCurv) maxLookCurv = k;

    const denom = mass * k - 0.5 * AIR_DENSITY * muEff * balanceFactor * aero.clA;
    const vSq = denom > 0.2 ? (muEff * balanceFactor * mass * GRAVITY) / denom : 108 * 108;
    const vCorner = Math.min(108, Math.max(19, Math.sqrt(Math.max(320, vSq))));

    // Braking distance margin to decelerate down to vCorner
    const dfAvg = 0.5 * AIR_DENSITY * aero.clA * ((st.speedMs + vCorner) * 0.5) ** 2;
    const decelCap = (muEff * brakeEfficiency * (mass * GRAVITY + dfAvg) * 1.12 + aero.dragN * 0.5) / mass;
    const allowedNow = Math.sqrt(vCorner * vCorner + 2 * decelCap * Math.max(0, distM - 6));
    if (allowedNow < targetLimitMs) targetLimitMs = allowedNow;
  }

  let throttlePct = 100;
  let brakePct = 0;
  let ax = 0;

  if (st.speedMs > targetLimitMs + 0.8) {
    // Braking zone
    const overRatio = Math.min(1, (st.speedMs - targetLimitMs) / 14 + 0.35);
    throttlePct = 0;
    brakePct = Math.round(overRatio * 100);
    const maxDecel = (muEff * brakeEfficiency * (mass * GRAVITY + aero.downforceN) * 1.15 + aero.dragN) / mass;
    ax = -overRatio * maxDecel;
  } else if (st.speedMs > targetLimitMs - 1.4 && currentSample.absCurvature > 0.0055) {
    // Trail / apex maintenance
    throttlePct = 38;
    brakePct = 0;
    ax = -0.25;
  } else {
    // Smooth traction-limited throttle ramp out of apex
    const latLoadFrac = Math.min(1, Math.abs(st.latG) / 3.9);
    const targetThrottle = Math.round(100 - latLoadFrac * 36);
    throttlePct = Math.round(st.throttlePct + (targetThrottle - st.throttlePct) * Math.min(1, clampedDt * 8));
    brakePct = 0;
    const enginePowerW = team.powerKw * 1000 * (throttlePct / 100);
    const maxTractionF = muEff * (mass * GRAVITY + aero.downforceN) * 0.94;
    const wheelF = Math.min(enginePowerW / Math.max(st.speedMs, 14), maxTractionF);
    ax = (wheelF - effDragN) / mass;
  }

  st.speedMs = Math.max(18, Math.min(108, st.speedMs + ax * clampedDt));
  st.speedKmh = st.speedMs * 3.6;
  const { gear, rpm } = mapSpeedToGearRpm(st.speedKmh);
  st.gear = gear;
  // Subtle downshift flare blip when decelerating into hairpins
  st.rpm = brakePct > 40 ? Math.min(13200, rpm + 650) : rpm;
  st.throttlePct = throttlePct;
  st.brakePct = brakePct;
  st.lonG = ax / GRAVITY;
  st.latG = (st.speedMs * st.speedMs * currentSample.curvature) / GRAVITY;
  st.drsActive = drsActive;
  st.frontLockup = lockupRisk && brakePct > 55;

  // Suspension pitch/roll & steering animation
  const suspFactor = 1.25 - setup.suspensionStiffness * 0.06;
  st.pitchRad += (Math.max(-0.04, Math.min(0.04, -st.lonG * 0.012 * suspFactor)) - st.pitchRad) * 0.18;
  st.rollRad += (Math.max(-0.045, Math.min(0.045, -st.latG * 0.013 * suspFactor)) - st.rollRad) * 0.18;
  st.steerRad += (Math.max(-0.42, Math.min(0.42, currentSample.curvature * 19)) - st.steerRad) * 0.25;

  // Thermal & wear evolution (Rule 3, 4, 6, 7)
  const ambientCooling = 26 - (setup.trackWetness / 100) * 14;
  const lateralLoad = Math.abs(st.latG);
  const dryMult = setup.trackWetness < 15 ? spec.dryOverheatRate : Math.max(0.65, 1 - (setup.trackWetness / 100) * 0.55);
  const pressHeat = 1 + (22 - setup.tirePressure) * 0.04;
  const lockHeatFront = st.frontLockup ? 6.5 : 0;

  const targetBase =
    ambientCooling +
    (st.speedKmh * 0.14 + lateralLoad * 9.5 + (brakePct / 100) * 14) * dryMult * pressHeat;

  const rightLoad = Math.max(0, -st.latG * 2.2);
  const leftLoad = Math.max(0, st.latG * 2.2);
  const heatAlpha = Math.min(1, clampedDt * 0.45);
  st.tireTemps.fl += (targetBase + leftLoad + lockHeatFront - st.tireTemps.fl) * heatAlpha;
  st.tireTemps.fr += (targetBase + rightLoad + lockHeatFront - st.tireTemps.fr) * heatAlpha;
  st.tireTemps.rl += (targetBase + leftLoad * 0.8 + (throttlePct / 100) * 4.5 - st.tireTemps.rl) * heatAlpha;
  st.tireTemps.rr += (targetBase + rightLoad * 0.8 + (throttlePct / 100) * 4.5 - st.tireTemps.rr) * heatAlpha;

  const lapProgressDt = (st.speedMs * clampedDt) / TRACK_LENGTH_M;
  st.tireWearPct = Math.min(100, st.tireWearPct + lapProgressDt * spec.wearPerLap * team.wearMult * (st.frontLockup ? 1.8 : 1));
  st.fuelKg = Math.max(2, st.fuelKg - lapProgressDt * 1.65);

  const prevU = st.u;
  const prevSector = currentSample.sector;
  st.u = (st.u + lapProgressDt) % 1;
  st.lapElapsedS += clampedDt;
  st.sectorElapsedS += clampedDt;
  st.simTimeS += clampedDt;

  const newSector = sampleTrackAt(st.u).sector;
  if (newSector !== prevSector) {
    st.sectorTimes[prevSector - 1] = st.sectorElapsedS;
    st.sectorElapsedS = 0;
    st.currentSector = newSector;
  }

  if (prevU > 0.85 && st.u < 0.15) {
    st.lastLapS = st.lapElapsedS;
    if (st.bestLapS === null || st.lapElapsedS < st.bestLapS) {
      st.bestLapS = st.lapElapsedS;
    }
    st.lapElapsedS = 0;
    st.lapNumber += 1;
    // Reset tire wear subtly if past 95% on long infinite test laps so demo car stays fast
    if (st.tireWearPct > 92) st.tireWearPct = 4;
  }
}

export function getWeatherWetnessAtLap(scenario: WeatherScenario, lap: number, totalLaps: number): number {
  if (scenario === 'dry') return 0;
  if (scenario === 'dry-to-rain') {
    const rainStart = Math.round(totalLaps * 0.42);
    if (lap < rainStart) return 0;
    return Math.min(82, (lap - rainStart + 1) * 18);
  }
  // wet-to-dry
  const dryStart = Math.round(totalLaps * 0.45);
  if (lap < dryStart) return 75 - Math.round((lap / Math.max(1, dryStart)) * 20);
  return Math.max(0, 55 - (lap - dryStart + 1) * 14);
}

/**
 * Deterministic multi-stint race simulator driven by the single shared physics & tire/fuel/weather rules.
 */
export function simulateStrategyPlan(
  plan: StrategyPlan,
  totalLaps: number,
  scenario: WeatherScenario,
  baseSetup: CarSetup,
  livery: LiveryId = 'redbull'
): StrategyResult {
  const laps: StrategyLapPoint[] = [];
  const team = TEAM_SPECS[livery];
  let cumTimeS = 0;
  let currentCompound: TireCompound = plan.startCompound;
  let wearPct = 2;
  const startFuel = Math.min(105, Math.max(20, totalLaps * 1.65));

  // Base lap speed reference for clean air & current wing/suspension setup
  const pitLossS = 21.4;

  for (let lap = 1; lap <= totalLaps; lap++) {
    let pitted = false;
    if (lap === plan.pitLap1) {
      currentCompound = plan.stint2Compound;
      wearPct = 0;
      pitted = true;
    } else if (plan.stops === 2 && lap === plan.pitLap2) {
      currentCompound = plan.stint3Compound;
      wearPct = 0;
      pitted = true;
    }

    const wetness = getWeatherWetnessAtLap(scenario, lap, totalLaps);
    const fuelKg = Math.max(2, startFuel - (lap - 1) * 1.6);
    const spec = COMPOUND_SPECS[currentCompound];
    const tempBase =
      wetness < 12 && (currentCompound === 'Intermediate' || currentCompound === 'Wet')
        ? spec.optTempMax + 18
        : (spec.optTempMin + spec.optTempMax) * 0.5 + wearPct * 0.08;

    const setupForLap: CarSetup = {
      ...baseSetup,
      compound: currentCompound,
      trackWetness: wetness,
    };

    const pred = predictSetupLapTime(setupForLap, fuelKg, tempBase, wearPct, true, livery);
    const lapTimeS = pred.lapTimeS + (pitted ? pitLossS : 0);
    cumTimeS += lapTimeS;

    laps.push({
      lap,
      lapTimeS,
      cumTimeS,
      compound: currentCompound,
      wetnessPct: wetness,
      pitted,
    });

    const dryOverheatWear = wetness < 10 && (currentCompound === 'Wet' || currentCompound === 'Intermediate') ? 2.4 : 1.0;
    wearPct = Math.min(99, wearPct + spec.wearPerLap * team.wearMult * dryOverheatWear);
  }

  return {
    id: plan.id,
    name: plan.name,
    totalTimeS: cumTimeS,
    avgLapS: cumTimeS / totalLaps,
    laps,
    isFastest: false,
    gapToFastestS: 0,
  };
}

export function optimizeStrategies(
  totalLaps: number,
  scenario: WeatherScenario,
  baseSetup: CarSetup,
  livery: LiveryId = 'redbull'
): { bestPlan: StrategyPlan; bestResult: StrategyResult; explanation: string } {
  const candidates: StrategyPlan[] = [];
  const p1Low = Math.max(5, Math.round(totalLaps * 0.28));
  const p1Mid = Math.max(6, Math.round(totalLaps * 0.45));
  const p2High = Math.min(totalLaps - 4, Math.round(totalLaps * 0.68));

  const dryPool: TireCompound[] = ['Soft', 'Medium', 'Hard'];

  if (scenario === 'dry') {
    // Search 1-stop & 2-stop dry combinations
    for (const c1 of dryPool) {
      for (const c2 of dryPool) {
        if (c1 === c2) continue;
        candidates.push({
          id: 'A',
          name: `Optimal 1-Stop (${c1} → ${c2})`,
          stops: 1,
          startCompound: c1,
          stint2Compound: c2,
          stint3Compound: c2,
          pitLap1: c1 === 'Soft' ? p1Low : p1Mid,
          pitLap2: p2High,
        });
        for (const c3 of dryPool) {
          candidates.push({
            id: 'A',
            name: `Optimal 2-Stop (${c1} → ${c2} → ${c3})`,
            stops: 2,
            startCompound: c1,
            stint2Compound: c2,
            stint3Compound: c3,
            pitLap1: p1Low,
            pitLap2: p2High,
          });
        }
      }
    }
  } else if (scenario === 'dry-to-rain') {
    const rainTrigger = Math.round(totalLaps * 0.42);
    for (const startC of ['Soft', 'Medium'] as TireCompound[]) {
      for (const wetC of ['Intermediate', 'Wet'] as TireCompound[]) {
        for (const pitLap of [rainTrigger, Math.min(totalLaps - 3, rainTrigger + 2)]) {
          candidates.push({
            id: 'A',
            name: `Weather 1-Stop (${startC} → ${wetC})`,
            stops: 1,
            startCompound: startC,
            stint2Compound: wetC,
            stint3Compound: wetC,
            pitLap1: pitLap,
            pitLap2: p2High,
          });
        }
        candidates.push({
          id: 'A',
          name: `Aggressive 2-Stop (${startC} → Inter → Wet)`,
          stops: 2,
          startCompound: startC,
          stint2Compound: 'Intermediate',
          stint3Compound: wetC,
          pitLap1: rainTrigger,
          pitLap2: Math.min(totalLaps - 3, rainTrigger + 5),
        });
      }
    }
  } else {
    const dryTrigger = Math.round(totalLaps * 0.52);
    for (const wetC of ['Wet', 'Intermediate'] as TireCompound[]) {
      for (const endC of ['Medium', 'Soft'] as TireCompound[]) {
        candidates.push({
          id: 'A',
          name: `Drying 1-Stop (${wetC} → ${endC})`,
          stops: 1,
          startCompound: wetC,
          stint2Compound: endC,
          stint3Compound: endC,
          pitLap1: dryTrigger,
          pitLap2: p2High,
        });
        candidates.push({
          id: 'A',
          name: `Transition 2-Stop (${wetC} → Inter → ${endC})`,
          stops: 2,
          startCompound: wetC,
          stint2Compound: 'Intermediate',
          stint3Compound: endC,
          pitLap1: Math.max(4, Math.round(totalLaps * 0.3)),
          pitLap2: dryTrigger + 2,
        });
      }
    }
  }

  let bestPlan = candidates[0];
  let bestResult = simulateStrategyPlan(bestPlan, totalLaps, scenario, baseSetup, livery);

  for (let i = 1; i < candidates.length; i++) {
    const res = simulateStrategyPlan(candidates[i], totalLaps, scenario, baseSetup, livery);
    if (res.totalTimeS < bestResult.totalTimeS) {
      bestResult = res;
      bestPlan = candidates[i];
    }
  }

  const explanation =
    bestPlan.stops === 1
      ? `The 1-stop ${bestPlan.startCompound} → ${bestPlan.stint2Compound} plan (box Lap ${bestPlan.pitLap1}) minimizes 21.4s pit-lane losses while keeping tires inside their peak grip window.`
      : `The 2-stop ${bestPlan.startCompound} → ${bestPlan.stint2Compound} → ${bestPlan.stint3Compound} strategy (box L${bestPlan.pitLap1} & L${bestPlan.pitLap2}) overcomes an extra 21.4s pit loss through higher stint grip and fresher tread.`;

  return { bestPlan, bestResult, explanation };
}

export function formatLapTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '--:--.---';
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(3)}`;
}

export function formatRaceTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  return `${mins}m ${rem < 10 ? '0' : ''}${rem.toFixed(1)}s`;
}
