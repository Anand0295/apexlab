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
  sector: 1 | 2 | 3;
}

// Fictional closed high-speed & technical ApexLab Grand Prix Circuit (~5.24 km scaled cleanly to 3D scene meters)
const WAYPOINTS: [number, number, number][] = [
  [0, 0, -210],
  [0, 0, 0],
  [0, 0.4, 210],        // Long Main Straight (DRS zone)
  [26, 0.9, 280],       // Turn 1 Heavy Braking Hairpin
  [105, 1.4, 275],
  [145, 2.8, 195],      // Uphill Sweep
  [95, 3.6, 110],       // Turn 3 Technical Right
  [155, 4.2, 35],       // Fast Chicane Entry
  [230, 3.5, -20],
  [265, 2.2, -110],     // Back Straight
  [215, 1.5, -205],     // Turn 6 Tight Hairpin
  [130, 1.0, -175],
  [85, 0.8, -245],      // High-downforce Turn 8 Sweeper
  [15, 0.2, -265],      // Final Corner onto Main Straight
];

const CONTROL_VECTORS = WAYPOINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
export const TRACK_CURVE = new THREE.CatmullRomCurve3(CONTROL_VECTORS, true, 'catmullrom', 0.45);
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

  return samples;
}

export const TRACK_SAMPLES: TrackSample[] = buildTrackSamples();

export function sampleTrackAt(u: number): TrackSample {
  const normU = ((u % 1) + 1) % 1;
  const idx = Math.floor(normU * TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT;
  return TRACK_SAMPLES[idx];
}

export function interpolateTrackPose(u: number): {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  curvature: number;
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

  return { pos, tangent, normal, curvature, sector: s0.sector };
}
