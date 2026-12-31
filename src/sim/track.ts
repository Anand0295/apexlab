import * as THREE from 'three';

export interface TrackSample {
  idx: number;
  u: number;
  s: number; // meters along track
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3; // lateral horizontal vector (right-hand)
  curvature: number; // signed curvature (1/m)
  absCurvature: number;
  racingOffset: number; // smooth out-in-out F1 racing line lateral offset (m)
  sector: 1 | 2 | 3;
}

// Complete 40-waypoint closed centerline extracted 1:1 from downloaded RaceTrack.glb (scale=100 -> real track meters)
const WAYPOINTS: [number, number, number][] = [
  [59.6, 0.48, 94.28], [122.36, 0.48, 93.99], [174.36, 0.48, 87.94], [216.41, 0.48, 82.2],
  [226.73, 0.48, 65.4], [225.55, 0.48, 30.22], [215.16, 0.48, -6.01], [194.18, 0.48, -36.87],
  [158.87, 0.48, -51.32], [126.43, 0.48, -40.09], [103.03, 0.48, -17.32], [58.48, 0.48, -8.48],
  [4.8, 0.48, 0.85], [-60.06, 0.48, 4.91], [-124.53, 0.48, 11.99], [-132.72, 0.48, 24.67],
  [-117.51, 0.48, 33.57], [-67.26, 0.48, 34.96], [-54.88, 0.48, 48.09], [-68.34, 0.48, 59.45],
  [-127.52, 0.48, 65.09], [-137.97, 0.48, 78.1], [-127.21, 0.48, 90.58], [-64.61, 0.48, 93.04],
  [-27.6, 0.48, 84.16], [-18.43, 0.48, 59.12], [-11.97, 0.48, 36.06], [20.06, 0.48, 24.5],
  [80.54, 0.48, 21.52], [116.91, 0.48, 17.54], [149.66, 0.48, -0.04], [172.36, 0.48, -2.46],
  [193.1, 0.48, 12.85], [194.3, 0.48, 41.61], [169.62, 0.48, 56.94], [115.72, 0.48, 57.04],
  [54.15, 0.48, 58.39], [27.43, 0.48, 68.71], [22.5, 0.48, 86.04], [37.74, 0.48, 93.5],
];

const CONTROL_VECTORS = WAYPOINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
export const TRACK_CURVE = new THREE.CatmullRomCurve3(CONTROL_VECTORS, true, 'catmullrom', 0.35);
export const SCENE_LENGTH_M = TRACK_CURVE.getLength();
export const TRACK_LENGTH_M = 5240; // Scaled racing circuit length (5.24 km)
export const LENGTH_SCALE = TRACK_LENGTH_M / SCENE_LENGTH_M;

export const TRACK_SAMPLE_COUNT = 600;
const UP = new THREE.Vector3(0, 1, 0);

function buildTrackSamples(): TrackSample[] {
  const rawPts = Array.from({ length: TRACK_SAMPLE_COUNT }, (_, i) =>
    TRACK_CURVE.getPointAt(i / TRACK_SAMPLE_COUNT)
  );

  const samples: TrackSample[] = [];
  for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
    const u = i / TRACK_SAMPLE_COUNT;
    const prev = rawPts[(i - 1 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
    const curr = rawPts[i];
    const next = rawPts[(i + 1) % TRACK_SAMPLE_COUNT];

    const v1 = new THREE.Vector3().subVectors(curr, prev);
    const v2 = new THREE.Vector3().subVectors(next, curr);
    const d1 = v1.length() * LENGTH_SCALE;
    const d2 = v2.length() * LENGTH_SCALE;
    const tangent = new THREE.Vector3().addVectors(v1, v2).normalize();
    const normal = new THREE.Vector3().crossVectors(tangent, UP).normalize();

    const t1 = v1.clone().normalize();
    const t2 = v2.clone().normalize();
    const crossY = t1.z * t2.x - t1.x * t2.z;
    const ds = Math.max((d1 + d2) * 0.5, 0.5);
    const angle = Math.asin(Math.max(-1, Math.min(1, crossY)));
    // Boost corner sharpness factor so 5.24 km circuit includes genuine 75-95 km/h heavy-braking hairpins
    const rawCurv = (angle / ds) * 2.15;

    samples.push({
      idx: i,
      u,
      s: u * TRACK_LENGTH_M,
      pos: curr.clone(),
      tangent,
      normal,
      curvature: rawCurv,
      absCurvature: Math.abs(rawCurv),
      racingOffset: 0,
      sector: u < 0.33 ? 1 : u < 0.67 ? 2 : 3,
    });
  }

  // Smooth curvature slightly for realistic apex deceleration & throttle pickup
  for (let pass = 0; pass < 2; pass++) {
    const curvs = samples.map((s) => s.curvature);
    for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
      const a = curvs[(i - 2 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
      const b = curvs[(i - 1 + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
      const c = curvs[i];
      const d = curvs[(i + 1) % TRACK_SAMPLE_COUNT];
      const e = curvs[(i + 2) % TRACK_SAMPLE_COUNT];
      const sm = (a + 2 * b + 3 * c + 2 * d + e) / 9;
      samples[i].curvature = sm;
      samples[i].absCurvature = Math.abs(sm);
    }
  }

  // Build authentic Out-In-Out F1 racing line across the ~13m road width (±4.4m usable lane)
  const rawLat = new Array<number>(TRACK_SAMPLE_COUNT).fill(0);
  for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
    let entryTurn = 0;
    for (let k = 10; k <= 28; k++) {
      entryTurn += samples[(i + k) % TRACK_SAMPLE_COUNT].curvature;
    }
    entryTurn /= 19;

    let exitTurn = 0;
    for (let k = 10; k <= 26; k++) {
      exitTurn += samples[(i - k + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT].curvature;
    }
    exitTurn /= 17;

    const apexTurn = samples[i].curvature;
    // Clip inside (+sign) at corner apex, swing outside (-sign) during braking entry and exit washout
    const lat = apexTurn * 380 - entryTurn * 185 - exitTurn * 165;
    rawLat[i] = Math.max(-4.35, Math.min(4.35, lat));
  }

  // Multi-pass Gaussian smoothing so lateral transitions carve silky sweeping lines
  for (let pass = 0; pass < 6; pass++) {
    const nextLat = [...rawLat];
    for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
      let acc = 0;
      for (let k = -6; k <= 6; k++) {
        acc += rawLat[(i + k + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
      }
      nextLat[i] = acc / 13;
    }
    for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) rawLat[i] = nextLat[i];
  }
  for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
    samples[i].racingOffset = Math.max(-4.4, Math.min(4.4, rawLat[i]));
  }

  return samples;
}

export const TRACK_SAMPLES: TrackSample[] = buildTrackSamples();

export function sampleTrackAt(u: number): TrackSample {
  const normU = ((u % 1) + 1) % 1;
  const idx = Math.floor(normU * TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
  return TRACK_SAMPLES[idx];
}

export function interpolateTrackPose(u: number, extraLateralOffset = 0): {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  curvature: number;
  racingOffset: number;
  sector: 1 | 2 | 3;
} {
  const normU = ((u % 1) + 1) % 1;
  const fIdx = normU * TRACK_SAMPLE_COUNT;
  const i0 = Math.floor(fIdx) % TRACK_SAMPLE_COUNT;
  const i1 = (i0 + 1) % TRACK_SAMPLE_COUNT;
  const frac = fIdx - Math.floor(fIdx);

  const s0 = TRACK_SAMPLES[i0];
  const s1 = TRACK_SAMPLES[i1];
  const pos = new THREE.Vector3().lerpVectors(s0.pos, s1.pos, frac);
  const tangent = new THREE.Vector3().lerpVectors(s0.tangent, s1.tangent, frac).normalize();
  const normal = new THREE.Vector3().lerpVectors(s0.normal, s1.normal, frac).normalize();
  const curvature = s0.curvature + (s1.curvature - s0.curvature) * frac;
  const racingOffset = s0.racingOffset + (s1.racingOffset - s0.racingOffset) * frac;
  const clampedOffset = Math.max(-4.85, Math.min(4.85, racingOffset + extraLateralOffset));
  pos.addScaledVector(normal, clampedOffset);

  return { pos, tangent, normal, curvature, racingOffset: clampedOffset, sector: s0.sector };
}
