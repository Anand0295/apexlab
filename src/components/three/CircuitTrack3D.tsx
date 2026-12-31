import { Sky, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { stepRealTimeCar, TEAM_SPECS } from '../../sim/physicsModel';
import {
  interpolateTrackPose,
  sampleTrackAt,
  TRACK_LENGTH_M,
  TRACK_SAMPLES,
} from '../../sim/track';
import type {
  CarSetup,
  CircuitCameraMode,
  LiveryId,
  LivePhysicsState,
} from '../../sim/types';
import { type CarLivePose, RaceCar3D } from './RaceCar3D';

interface CircuitTrack3DProps {
  setup: CarSetup;
  livery: LiveryId;
  cameraMode: CircuitCameraMode;
  paused: boolean;
  simSpeed: 1 | 2 | 4;
  physicsRef: React.MutableRefObject<LivePhysicsState>;
}

interface CrowdSlot {
  x: number;
  y: number;
  z: number;
  phase: number;
}

const WORLD_URLS = {
  track: './models/world/RaceTrack.glb',
  grandstand: './models/world/kit_vip_grandstand.glb',
  paddock: './models/world/kit_f1_paddock.glb',
  gantry: './models/world/kit_fia_gantry.glb',
  lightsArch: './models/world/overheadLights.glb',
  floodlight: './models/world/kit_floodlight_tower.glb',
  tireBarrier: './models/world/kit_tire_barrier.glb',
  flagCheckers: './models/world/kenney_flagCheckers.glb',
  pitCrew: './models/world/pit_crew.glb',
  alpine: './models/world/scenery_alpine_peak.glb',
  pine: './models/world/scenery_pine_tree.glb',
  chopper: './models/world/bell_429_helicopter.glb',
  spectator: './models/world/football_spectator.glb',
} as const;

useGLTF.preload(WORLD_URLS.track);

function minDistToTrack(x: number, z: number): number {
  let minD2 = Infinity;
  for (let i = 0; i < TRACK_SAMPLES.length; i += 3) {
    const p = TRACK_SAMPLES[i].pos;
    const dx = p.x - x;
    const dz = p.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function groundGlbClone(src: THREE.Object3D, scale = 1): THREE.Object3D {
  const c = src.clone(true);
  c.scale.setScalar(scale);
  c.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c);
  c.position.y -= box.min.y - 0.35;
  c.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return c;
}

const RealRaceTrackMesh: React.FC = () => {
  const raceTrackGltf = useGLTF(WORLD_URLS.track);
  const circuitModel = useMemo(() => {
    const clone = raceTrackGltf.scene.clone(true);
    clone.scale.setScalar(100);
    clone.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.receiveShadow = true;
        if (/BARRIER|Plane\.01[012]/i.test(m.name)) m.castShadow = true;
        if (/Plane\.009/i.test(m.name) && m.material && 'color' in m.material) {
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          mat.color.set('#355c28');
          mat.roughness = 0.94;
          m.material = mat;
        }
      }
    });
    return clone;
  }, [raceTrackGltf.scene]);

  return <primitive object={circuitModel} />;
};

const StadiumArchitectureAndCrowd: React.FC = () => {
  const crowdInstRef = useRef<THREE.InstancedMesh>(null);
  const crowdDummy = useMemo(() => new THREE.Object3D(), []);
  const crowdTickRef = useRef(0);

  const grandstandGltf = useGLTF(WORLD_URLS.grandstand);
  const paddockGltf = useGLTF(WORLD_URLS.paddock);
  const gantryGltf = useGLTF(WORLD_URLS.gantry);
  const lightsArchGltf = useGLTF(WORLD_URLS.lightsArch);
  const floodlightGltf = useGLTF(WORLD_URLS.floodlight);
  const tireBarrierGltf = useGLTF(WORLD_URLS.tireBarrier);
  const flagGltf = useGLTF(WORLD_URLS.flagCheckers);
  const alpineGltf = useGLTF(WORLD_URLS.alpine);
  const pineGltf = useGLTF(WORLD_URLS.pine);
  const spectatorGltf = useGLTF(WORLD_URLS.spectator);

  const spectatorAsset = useMemo(() => {
    let geo: THREE.BufferGeometry | null = null;
    spectatorGltf.scene.traverse((obj) => {
      if (!geo && (obj as THREE.Mesh).isMesh) {
        geo = (obj as THREE.Mesh).geometry;
      }
    });
    return geo;
  }, [spectatorGltf.scene]);

  const worldObjects = useMemo(() => {
    const propsGroup: THREE.Object3D[] = [];
    const crowdSlots: CrowdSlot[] = [];

    const s0 = TRACK_SAMPLES[0];
    const gantry = groundGlbClone(gantryGltf.scene, 0.88);
    gantry.position.x = s0.pos.x;
    gantry.position.z = s0.pos.z;
    gantry.rotation.y = Math.atan2(s0.tangent.x, s0.tangent.z);
    propsGroup.push(gantry);

    const drsSample = sampleTrackAt(0.06);
    const lightsArch = groundGlbClone(lightsArchGltf.scene, 14.5);
    lightsArch.position.set(
      drsSample.pos.x - drsSample.normal.x * 7.2,
      0.44,
      drsSample.pos.z - drsSample.normal.z * 7.2
    );
    lightsArch.rotation.y = Math.atan2(drsSample.tangent.x, drsSample.tangent.z) - Math.PI / 2;
    propsGroup.push(lightsArch);

    // Place Paddock cleanly on OUTSIDE of main straight (Z ~ 124, completely clear of infield hairpin at Z ~ 58!)
    const pMid = sampleTrackAt(0.02);
    const paddock = groundGlbClone(paddockGltf.scene, 0.82);
    paddock.position.x = pMid.pos.x - pMid.normal.x * 26;
    paddock.position.z = pMid.pos.z - pMid.normal.z * 26;
    paddock.rotation.y = Math.atan2(pMid.tangent.x, pMid.tangent.z) + Math.PI / 2;
    if (minDistToTrack(paddock.position.x, paddock.position.z) >= 18) {
      propsGroup.push(paddock);
    }

    const standSpots = [
      { u: 0.055, side: -1, dist: 28 },
      { u: 0.21, side: 1, dist: 26 },
      { u: 0.36, side: -1, dist: 27 },
      { u: 0.57, side: 1, dist: 26 },
      { u: 0.82, side: 1, dist: 26 },
    ];
    const placedStands: { x: number; z: number }[] = [];
    standSpots.forEach((sp) => {
      const s = sampleTrackAt(sp.u);
      const sx = s.pos.x + s.normal.x * sp.side * sp.dist;
      const sz = s.pos.z + s.normal.z * sp.side * sp.dist;
      const endA = { x: sx + s.tangent.x * 16, z: sz + s.tangent.z * 16 };
      const endB = { x: sx - s.tangent.x * 16, z: sz - s.tangent.z * 16 };
      if (minDistToTrack(sx, sz) < 19 || minDistToTrack(endA.x, endA.z) < 16 || minDistToTrack(endB.x, endB.z) < 16) return;
      if (placedStands.some((p) => Math.hypot(p.x - sx, p.z - sz) < 42)) return;

      const yaw = Math.atan2(-s.normal.x * sp.side, -s.normal.z * sp.side);
      const gs = groundGlbClone(grandstandGltf.scene, 0.95);
      gs.position.x = sx;
      gs.position.z = sz;
      gs.rotation.y = yaw;
      propsGroup.push(gs);
      placedStands.push({ x: sx, z: sz });

      for (let tier = 0; tier < 6; tier++) {
        const ly = 3.25 + tier * 1.05;
        const lz = 4.6 - tier * 1.48;
        for (let lx = -17.5; lx <= 17.5; lx += 1.45) {
          if (Math.abs(Math.round(lx * 7 + tier * 11)) % 9 === 0) continue;
          const wx = sx + (Math.cos(yaw) * lx + Math.sin(yaw) * lz) * 0.95;
          const wz = sz + (-Math.sin(yaw) * lx + Math.cos(yaw) * lz) * 0.95;
          crowdSlots.push({ x: wx, y: 0.35 + (ly + 2.5) * 0.95, z: wz, phase: lx * 0.4 + tier });
        }
      }
    });

    for (let i = 0; i < 10; i++) {
      const s = sampleTrackAt(i / 10);
      const sign = i % 2 === 0 ? 1 : -1;
      const fx = s.pos.x + s.normal.x * sign * 22;
      const fz = s.pos.z + s.normal.z * sign * 22;
      if (minDistToTrack(fx, fz) < 15) continue;
      const fl = groundGlbClone(floodlightGltf.scene, 0.95);
      fl.position.x = fx;
      fl.position.z = fz;
      fl.rotation.y = Math.atan2(-s.normal.x * sign, -s.normal.z * sign);
      propsGroup.push(fl);
    }

    [0.14, 0.45, 0.68].forEach((u) => {
      const s = sampleTrackAt(u);
      const tb = groundGlbClone(tireBarrierGltf.scene, 2.2);
      tb.position.x = s.pos.x + s.normal.x * 9.5;
      tb.position.z = s.pos.z + s.normal.z * 9.5;
      propsGroup.push(tb);
    });

    [-10, 10].forEach((off) => {
      const fl = groundGlbClone(flagGltf.scene, 3.6);
      fl.position.set(s0.pos.x + s0.normal.x * off, 0.4, s0.pos.z + s0.normal.z * off);
      propsGroup.push(fl);
    });

    for (let i = 0; i < 65; i++) {
      const ang = (i * 2.39996) % 6.283;
      const rad = 75 + ((i * 43) % 185);
      const tx = 45 + Math.cos(ang) * rad;
      const tz = 30 + Math.sin(ang) * rad;
      if (minDistToTrack(tx, tz) < 22) continue;
      if (placedStands.some((p) => Math.hypot(p.x - tx, p.z - tz) < 32)) continue;
      const pine = groundGlbClone(pineGltf.scene, 0.85 + (i % 4) * 0.2);
      pine.position.x = tx;
      pine.position.z = tz;
      pine.rotation.y = i * 1.1;
      propsGroup.push(pine);
    }

    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const rad = 320 + (i % 3) * 42;
      const peak = groundGlbClone(alpineGltf.scene, 2.4 + (i % 4) * 0.4);
      peak.position.x = 45 + Math.cos(ang) * rad;
      peak.position.z = 30 + Math.sin(ang) * rad;
      peak.rotation.y = ang + i * 0.5;
      propsGroup.push(peak);
    }

    return { propsGroup, crowdSlots };
  }, [
    gantryGltf.scene,
    lightsArchGltf.scene,
    paddockGltf.scene,
    grandstandGltf.scene,
    floodlightGltf.scene,
    tireBarrierGltf.scene,
    flagGltf.scene,
    pineGltf.scene,
    alpineGltf.scene,
  ]);

  useEffect(() => {
    const inst = crowdInstRef.current;
    if (!inst || !worldObjects.crowdSlots.length) return;
    const dummy = new THREE.Object3D();
    const shirtCols = [
      new THREE.Color('#e10600'),
      new THREE.Color('#ff8000'),
      new THREE.Color('#1d4ed8'),
      new THREE.Color('#f8fafc'),
      new THREE.Color('#14b8a6'),
      new THREE.Color('#facc15'),
    ];
    worldObjects.crowdSlots.forEach((sl, i) => {
      dummy.position.set(sl.x, sl.y, sl.z);
      dummy.scale.setScalar(1.35);
      dummy.rotation.set(0, (i * 0.7) % 6.28, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, shirtCols[i % shirtCols.length]);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [worldObjects.crowdSlots]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    crowdTickRef.current += dt;
    if (crowdInstRef.current && worldObjects.crowdSlots.length && crowdTickRef.current > 0.04) {
      crowdTickRef.current = 0;
      const tClock = state.clock.elapsedTime;
      const slots = worldObjects.crowdSlots;
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        const hop = Math.max(0, Math.sin(tClock * 5.2 + sl.phase)) * 0.18;
        crowdDummy.position.set(sl.x, sl.y + hop, sl.z);
        crowdDummy.scale.setScalar(1.35);
        crowdDummy.updateMatrix();
        crowdInstRef.current.setMatrixAt(i, crowdDummy.matrix);
      }
      crowdInstRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      {worldObjects.propsGroup.map((obj, idx) => (
        <primitive key={idx} object={obj} />
      ))}
      {spectatorAsset && worldObjects.crowdSlots.length > 0 && (
        <instancedMesh
          ref={crowdInstRef}
          args={[spectatorAsset, undefined, worldObjects.crowdSlots.length]}
        >
          <meshStandardMaterial roughness={0.8} />
        </instancedMesh>
      )}
    </>
  );
};

const BroadcastHelicopter: React.FC = () => {
  const chopperRef = useRef<THREE.Group>(null);
  const chopperGltf = useGLTF(WORLD_URLS.chopper);
  const chopperModel = useMemo(() => {
    const c = chopperGltf.scene.clone(true);
    c.scale.setScalar(0.55);
    c.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) m.castShadow = true;
    });
    return c;
  }, [chopperGltf.scene]);

  useFrame((state) => {
    if (chopperRef.current) {
      const tClock = state.clock.elapsedTime;
      const hAng = tClock * 0.14;
      chopperRef.current.position.set(45 + Math.cos(hAng) * 140, 56 + Math.sin(tClock * 0.8) * 3, 30 + Math.sin(hAng) * 140);
      chopperRef.current.rotation.y = -hAng + Math.PI;
    }
  });

  return (
    <group ref={chopperRef} position={[45, 56, 30]}>
      <primitive object={chopperModel} />
    </group>
  );
};

const ALL_LIVERIES: LiveryId[] = ['redbull', 'mercedes', 'mclaren', 'williams'];

// Pit lane aligned beside kit_f1_paddock.glb on outside of main straight (-normal = +Z)
const PIT_BOX_U: Record<LiveryId, number> = {
  redbull: 0.004,
  mercedes: 0.015,
  mclaren: 0.026,
  williams: 0.037,
};

function computePitLaneLateralOffset(uRaw: number, pitPhase: string): number {
  if (pitPhase === 'track') return 0;
  const u = ((uRaw % 1) + 1) % 1;
  // Unwrap around start/finish (u >= 0.85 mapped negative so entry -> box -> exit is continuous)
  const uCont = u > 0.5 ? u - 1 : u; // -0.08 .. +0.10
  if (uCont < -0.075) return 0;
  if (uCont < -0.032) {
    const t = (uCont - -0.075) / 0.043;
    return -13.2 * (t * t * (3 - 2 * t));
  }
  if (uCont <= 0.052) return -13.2;
  if (uCont <= 0.092) {
    const t = 1 - (uCont - 0.052) / 0.04;
    return -13.2 * (t * t * (3 - 2 * t));
  }
  return 0;
}

interface RivalBrainState {
  livery: LiveryId;
  u: number;
  speedMs: number;
  compound: CarSetup['compound'];
  nextCompound: CarSetup['compound'];
  tireWearPct: number;
  lap: number;
  pitLap: number;
  pitPhase: 'track' | 'entry' | 'box' | 'exit';
  pitTimerS: number;
  paceMult: number;
  aggression: number;
  latOffset: number;
  drsCooldown: number;
}

const PitCrewAnimatedBoxes: React.FC<{
  boxActiveRef: React.MutableRefObject<Record<LiveryId, boolean>>;
}> = ({ boxActiveRef }) => {
  const crewGltf = useGLTF(WORLD_URLS.pitCrew);
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});

  const mechanics = useMemo(() => {
    const list: {
      key: string;
      livery: LiveryId;
      pos: [number, number, number];
      yaw: number;
      phase: number;
      role: 'wheel' | 'jack';
      sideSign: number;
    }[] = [];

    ALL_LIVERIES.forEach((teamId) => {
      const boxSample = sampleTrackAt(PIT_BOX_U[teamId]);
      const baseX = boxSample.pos.x - boxSample.normal.x * 13.2;
      const baseZ = boxSample.pos.z - boxSample.normal.z * 13.2;
      const fwdX = boxSample.tangent.x;
      const fwdZ = boxSample.tangent.z;
      const outX = -boxSample.normal.x;
      const outZ = -boxSample.normal.z;
      const carYaw = Math.atan2(fwdX, fwdZ);

      // 4 mechanics positioned symmetrically around the car's pit box
      const slots: { df: number; dout: number; yawOff: number; role: 'wheel' | 'jack'; sideSign: number }[] = [
        { df: 1.5, dout: 1.9, yawOff: Math.PI, role: 'wheel', sideSign: 1 },
        { df: 1.5, dout: -1.9, yawOff: 0, role: 'wheel', sideSign: -1 },
        { df: -1.4, dout: 1.9, yawOff: Math.PI, role: 'wheel', sideSign: 1 },
        { df: -1.4, dout: -1.9, yawOff: 0, role: 'wheel', sideSign: -1 },
        { df: 3.1, dout: 0.0, yawOff: Math.PI, role: 'jack', sideSign: 0 },
      ];

      slots.forEach((sl, sIdx) => {
        list.push({
          key: `${teamId}-${sIdx}`,
          livery: teamId,
          pos: [baseX + fwdX * sl.df + outX * sl.dout, 0.48, baseZ + fwdZ * sl.df + outZ * sl.dout],
          yaw: carYaw + sl.yawOff,
          phase: sIdx * 1.3,
          role: sl.role,
          sideSign: sl.sideSign,
        });
      });
    });
    return list;
  }, []);

  const clonedModels = useMemo(() => {
    const out: Record<string, THREE.Object3D> = {};
    mechanics.forEach((m) => {
      const c = crewGltf.scene.clone(true);
      const teamCol = TEAM_SPECS[m.livery].accent;
      c.scale.setScalar(0.95);
      c.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh && mesh.material) {
          mesh.castShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const tinted = mats.map((orig) => {
            const mat = (orig as THREE.MeshStandardMaterial).clone();
            if (mat.color && mat.color.b > mat.color.r * 1.25) {
              mat.color.set(teamCol).multiplyScalar(0.75);
            }
            return mat;
          });
          mesh.material = Array.isArray(mesh.material) ? tinted : tinted[0];
        }
      });
      out[m.key] = c;
    });
    return out;
  }, [crewGltf.scene, mechanics]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    mechanics.forEach((m) => {
      const grp = groupRefs.current[m.key];
      if (!grp) return;
      const busy = boxActiveRef.current[m.livery];
      if (busy) {
        const work = Math.sin(t * 14 + m.phase);
        grp.position.set(m.pos[0], m.pos[1] - (m.role === 'wheel' ? 0.18 : 0.05) + Math.abs(work) * 0.08, m.pos[2]);
        grp.rotation.set(m.role === 'wheel' ? 0.25 : 0.15 * work, m.yaw, 0);
      } else {
        const idle = Math.sin(t * 1.8 + m.phase) * 0.03;
        grp.position.set(m.pos[0], m.pos[1] + Math.max(0, idle), m.pos[2]);
        grp.rotation.set(0, m.yaw, 0);
      }
    });
  });

  return (
    <>
      {mechanics.map((m) => (
        <group
          key={m.key}
          ref={(el) => {
            groupRefs.current[m.key] = el;
          }}
          position={m.pos}
        >
          <primitive object={clonedModels[m.key]} />
        </group>
      ))}
    </>
  );
};

const RivalRacePack: React.FC<{
  playerLivery: LiveryId;
  setup: CarSetup;
  paused: boolean;
  simSpeed: 1 | 2 | 4;
  physicsRef: React.MutableRefObject<LivePhysicsState>;
  boxActiveRef: React.MutableRefObject<Record<LiveryId, boolean>>;
}> = ({ playerLivery, setup, paused, simSpeed, physicsRef, boxActiveRef }) => {
  const rivals = useMemo(
    () => ALL_LIVERIES.filter((l) => l !== playerLivery),
    [playerLivery]
  );

  const brainsRef = useRef<RivalBrainState[]>([]);
  const [rivalCompounds, setRivalCompounds] = useState<CarSetup['compound'][]>(['Soft', 'Medium', 'Hard']);
  useEffect(() => {
    const startComps: CarSetup['compound'][] = ['Soft', 'Medium', 'Hard'];
    const nextComps: CarSetup['compound'][] = ['Hard', 'Soft', 'Medium'];
    brainsRef.current = rivals.map((rv, idx) => ({
      livery: rv,
      u: (0.988 - idx * 0.011 + 1) % 1,
      speedMs: 63 - idx * 1.4,
      compound: startComps[idx % startComps.length],
      nextCompound: nextComps[idx % nextComps.length],
      tireWearPct: 6 + idx * 8,
      lap: 1,
      pitLap: idx + 1, // stagger pit stops across laps 1, 2, 3 so live pit stops always happen on track
      pitPhase: 'track',
      pitTimerS: 0,
      paceMult: 0.985 + (idx === 0 ? 0.025 : idx === 1 ? 0.012 : 0.002),
      aggression: 0.65 + idx * 0.14,
      latOffset: idx === 0 ? 1.8 : idx === 1 ? -1.9 : 0.4,
      drsCooldown: 0,
    }));
  }, [rivals]);

  const g0 = useRef<THREE.Group>(null);
  const g1 = useRef<THREE.Group>(null);
  const g2 = useRef<THREE.Group>(null);
  const pose0 = useRef<CarLivePose>({ speedMs: 68, brakePct: 0, pitchRad: 0, rollRad: 0, steerRad: 0, drsActive: false, frontLockup: false });
  const pose1 = useRef<CarLivePose>({ speedMs: 66, brakePct: 0, pitchRad: 0, rollRad: 0, steerRad: 0, drsActive: false, frontLockup: false });
  const pose2 = useRef<CarLivePose>({ speedMs: 64, brakePct: 0, pitchRad: 0, rollRad: 0, steerRad: 0, drsActive: false, frontLockup: false });
  const lookVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const brains = brainsRef.current;
    const groups = [g0.current, g1.current, g2.current];
    const poses = [pose0.current, pose1.current, pose2.current];
    const playerSt = physicsRef.current;

    // Reset pit-box flags before scanning current frame
    rivals.forEach((rv) => {
      boxActiveRef.current[rv] = false;
    });

    const stepDt = paused ? 0 : dt * simSpeed;

    brains.forEach((b, idx) => {
      const grp = groups[idx];
      const live = poses[idx];
      if (!grp || !live) return;

      if (stepDt > 0) {
        const subSteps = Math.max(1, Math.ceil(stepDt / 0.025));
        const h = stepDt / subSteps;

        for (let s = 0; s < subSteps; s++) {
          const teamSpec = TEAM_SPECS[b.livery];
          const cur = sampleTrackAt(b.u);
          const curK = Math.max(cur.absCurvature, 0.00018);

          // Trigger autonomous pit stop when pitLap reached at pit entry window
          if (b.pitPhase === 'track' && b.lap >= b.pitLap && b.u >= 0.915 && b.u <= 0.945) {
            b.pitPhase = 'entry';
            b.pitTimerS = 0;
          }

          if (b.pitPhase !== 'track') {
            const boxU = PIT_BOX_U[b.livery];
            if (b.pitPhase === 'entry' && Math.abs(b.u - boxU) < 0.006) {
              b.pitPhase = 'box';
              b.pitTimerS = 2.3;
              b.speedMs = 0;
            } else if (b.pitPhase === 'box') {
              b.speedMs = 0;
              b.pitTimerS = Math.max(0, b.pitTimerS - h);
              live.brakePct = 100;
              live.drsActive = false;
              if (b.pitTimerS <= 0.01) {
                b.compound = b.nextCompound;
                b.nextCompound = b.compound === 'Hard' ? 'Soft' : 'Medium';
                b.tireWearPct = 2;
                b.pitLap += 3;
                b.pitPhase = 'exit';
                setRivalCompounds((prev) => prev.map((c, ci) => (ci === idx ? b.compound : c)));
              }
            } else {
              const targetPitMs = 22.2;
              b.speedMs += (targetPitMs - b.speedMs) * Math.min(1, h * 4.5);
              b.u = (b.u + (b.speedMs * h) / TRACK_LENGTH_M) % 1;
              if (b.pitPhase === 'exit' && b.u > 0.092 && b.u < 0.3) {
                b.pitPhase = 'track';
              }
              live.brakePct = b.speedMs > targetPitMs + 1 ? 45 : 0;
              live.drsActive = false;
            }
          } else {
            // Independent corner look-ahead + DRS/slipstream overtaking brain
            let targetV = 104 * b.paceMult * (1 / Math.sqrt(teamSpec.dragMult));
            for (let kStep = 1; kStep <= 10; kStep++) {
              const ahead = sampleTrackAt(b.u + (kStep * 20) / TRACK_LENGTH_M);
              const ak = Math.max(ahead.absCurvature, 0.00018);
              const wearGrip = Math.max(0.84, 1 - b.tireWearPct * 0.0018);
              const vCorner = Math.min(
                104,
                Math.max(20, Math.sqrt((1.66 * teamSpec.mechGripMult * wearGrip * 9.81 * (1 + teamSpec.floorClMult * 0.65)) / ak))
              );
              const allowed = Math.sqrt(vCorner * vCorner + 2 * (18.5 * teamSpec.brakeMult) * (kStep * 20 - 6));
              if (allowed < targetV) targetV = allowed;
            }

            // Traffic awareness against player + sibling AI cars
            let blockedAhead = false;
            let bestPassOffset = Math.sin(b.u * Math.PI * 4 + idx * 1.9) * 1.4;
            const others = [
              { u: playerSt.u, speedMs: playerSt.speedMs, inPit: !!playerSt.inPitLane, off: 0 },
              ...brains.filter((_, j) => j !== idx).map((o) => ({ u: o.u, speedMs: o.speedMs, inPit: o.pitPhase !== 'track', off: o.latOffset })),
            ];
            for (const o of others) {
              if (o.inPit) continue;
              const du = ((o.u - b.u) + 1) % 1;
              if (du > 0.001 && du < 0.022) {
                blockedAhead = true;
                // Pull out to opposite side cleanly to execute overtake
                bestPassOffset = o.off >= 0 ? -3.4 : 3.4;
                if (du < 0.008 && b.speedMs > o.speedMs && b.aggression < 0.8) {
                  targetV = Math.min(targetV, o.speedMs * 0.99);
                }
              }
            }

            const onStraight = curK < 0.00085 && b.u < 0.16;
            const drsOn = onStraight && (blockedAhead || b.aggression > 0.72);
            if (drsOn) targetV *= 1.045;

            const accelRate = b.speedMs < targetV ? 11.5 * b.paceMult : -22.5 * teamSpec.brakeMult;
            b.speedMs = Math.max(19, Math.min(106, b.speedMs + accelRate * h));
            b.latOffset += (bestPassOffset - b.latOffset) * Math.min(1, h * (blockedAhead ? 3.2 : 1.4));

            const prevU = b.u;
            const duStep = (b.speedMs * h) / TRACK_LENGTH_M;
            b.u = (b.u + duStep) % 1;
            b.tireWearPct = Math.min(96, b.tireWearPct + duStep * 4.2 * teamSpec.wearMult);
            if (prevU > 0.85 && b.u < 0.15) b.lap += 1;

            live.brakePct = accelRate < -2 ? 75 : 0;
            live.drsActive = drsOn;
          }
        }
      }

      if (b.pitPhase === 'box') {
        boxActiveRef.current[b.livery] = true;
      }

      const pitOff = computePitLaneLateralOffset(b.u, b.pitPhase);
      const totalLat = b.pitPhase !== 'track' ? pitOff : b.latOffset;
      const rp = b.pitPhase !== 'track' ? sampleTrackAt(b.u) : interpolateTrackPose(b.u, totalLat);
      const nextBase = b.pitPhase !== 'track'
        ? sampleTrackAt(b.u + 6 / TRACK_LENGTH_M)
        : interpolateTrackPose(b.u + 6 / TRACK_LENGTH_M, totalLat);

      const posVec = b.pitPhase !== 'track'
        ? rp.pos.clone().addScaledVector(rp.normal, totalLat)
        : rp.pos;
      const nextVec = b.pitPhase !== 'track'
        ? nextBase.pos.clone().addScaledVector(nextBase.normal, computePitLaneLateralOffset(b.u + 6 / TRACK_LENGTH_M, b.pitPhase))
        : nextBase.pos;

      grp.position.copy(posVec);
      grp.position.y += 0.02;
      lookVec.copy(nextVec);
      grp.lookAt(lookVec.x, posVec.y + 0.02, lookVec.z);

      live.speedMs = b.speedMs;
      live.pitchRad = live.brakePct > 0 ? 0.026 : -0.008;
      live.rollRad = b.pitPhase !== 'track' ? 0 : Math.max(-0.045, Math.min(0.045, rp.curvature * 1.9));
      live.steerRad = b.pitPhase !== 'track' ? 0 : Math.max(-0.26, Math.min(0.26, rp.curvature * 11));
    });
  });

  const groupRefs = [g0, g1, g2];
  const poseRefs = [pose0, pose1, pose2];

  return (
    <>
      {rivals.map((rvLivery, idx) => (
        <group key={rvLivery} ref={groupRefs[idx]}>
          <RaceCar3D
            setup={{ ...setup, compound: rivalCompounds[idx] ?? setup.compound }}
            livery={rvLivery}
            livePoseRef={poseRefs[idx]}
          />
        </group>
      ))}
    </>
  );
};

export const CircuitTrack3D: React.FC<CircuitTrack3DProps> = ({
  setup,
  livery,
  cameraMode,
  paused,
  simSpeed,
  physicsRef,
}) => {
  const { camera } = useThree();
  const carRootRef = useRef<THREE.Group>(null);
  const boxActiveRef = useRef<Record<LiveryId, boolean>>({
    redbull: false,
    mercedes: false,
    mclaren: false,
    williams: false,
  });

  const carPoseRef = useRef<CarLivePose>({
    speedMs: 65,
    brakePct: 0,
    pitchRad: 0,
    rollRad: 0,
    steerRad: 0,
    drsActive: false,
    frontLockup: false,
  });

  const lookTargetVec = useMemo(() => new THREE.Vector3(), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = physicsRef.current;

    if (!paused) {
      for (let i = 0; i < simSpeed; i++) {
        stepRealTimeCar(st, dt, setup, livery);
      }
    }

    boxActiveRef.current[livery] = st.pitPhase === 'box';

    carPoseRef.current.speedMs = st.speedMs;
    carPoseRef.current.brakePct = st.brakePct;
    carPoseRef.current.pitchRad = st.pitchRad;
    carPoseRef.current.rollRad = st.rollRad;
    carPoseRef.current.steerRad = st.steerRad;
    carPoseRef.current.drsActive = st.drsActive;
    carPoseRef.current.frontLockup = st.frontLockup;

    const pPhase = st.pitPhase ?? 'track';
    const pitOff = computePitLaneLateralOffset(st.u, pPhase);
    let carPosVec: THREE.Vector3;
    let nextPosVec: THREE.Vector3;
    let aheadPosVec: THREE.Vector3;
    let tangentVec: THREE.Vector3;

    if (pPhase !== 'track') {
      const sNow = sampleTrackAt(st.u);
      const sNxt = sampleTrackAt(st.u + 6 / TRACK_LENGTH_M);
      const sAhd = sampleTrackAt(st.u + 15 / TRACK_LENGTH_M);
      carPosVec = sNow.pos.clone().addScaledVector(sNow.normal, pitOff);
      nextPosVec = sNxt.pos.clone().addScaledVector(sNxt.normal, computePitLaneLateralOffset(st.u + 6 / TRACK_LENGTH_M, pPhase));
      aheadPosVec = sAhd.pos.clone().addScaledVector(sAhd.normal, computePitLaneLateralOffset(st.u + 15 / TRACK_LENGTH_M, pPhase));
      tangentVec = sNow.tangent;
    } else {
      const pose = interpolateTrackPose(st.u, 0);
      const nextLinePose = interpolateTrackPose(st.u + 6 / TRACK_LENGTH_M, 0);
      const aheadPose = interpolateTrackPose(st.u + 15 / TRACK_LENGTH_M, 0);
      carPosVec = pose.pos;
      nextPosVec = nextLinePose.pos;
      aheadPosVec = aheadPose.pos;
      tangentVec = pose.tangent;
    }

    const lineFwd = new THREE.Vector3().subVectors(nextPosVec, carPosVec);
    if (lineFwd.lengthSq() > 0.0001) lineFwd.normalize();
    else lineFwd.copy(tangentVec);

    if (carRootRef.current) {
      carRootRef.current.position.copy(carPosVec);
      carRootRef.current.position.y += 0.02;
      if (pPhase !== 'box') {
        lookTargetVec.copy(nextPosVec);
        carRootRef.current.lookAt(lookTargetVec.x, carPosVec.y + 0.02, lookTargetVec.z);
      }
    }

    if (cameraMode === 'chase') {
      desiredCamPos
        .copy(carPosVec)
        .addScaledVector(lineFwd, -7.2)
        .add(new THREE.Vector3(0, 2.35, 0));
      camera.position.lerp(desiredCamPos, 0.28);
      lookTargetVec.copy(aheadPosVec).add(new THREE.Vector3(0, 0.78, 0));
      camera.lookAt(lookTargetVec);
    } else if (cameraMode === 'onboard') {
      desiredCamPos
        .copy(carPosVec)
        .addScaledVector(tangentVec, -0.3)
        .add(new THREE.Vector3(0, 1.32, 0));
      camera.position.copy(desiredCamPos);
      lookTargetVec.copy(carPosVec).addScaledVector(tangentVec, 25).add(new THREE.Vector3(0, 0.72, 0));
      camera.lookAt(lookTargetVec);
    } else if (cameraMode === 'heli') {
      desiredCamPos.set(carPosVec.x + 26, carPosVec.y + 48, carPosVec.z + 26);
      camera.position.lerp(desiredCamPos, 0.08);
      camera.lookAt(carPosVec);
    } else {
      const nearEnd = st.u > 0.45 && st.u < 0.85;
      desiredCamPos.set(nearEnd ? -85 : 155, 11.5, nearEnd ? 50 : 120);
      camera.position.lerp(desiredCamPos, 0.08);
      lookTargetVec.copy(carPosVec).add(new THREE.Vector3(0, 0.8, 0));
      camera.lookAt(lookTargetVec);
    }
  });

  return (
    <>
      <color attach="background" args={['#8ac7f4']} />
      <fogExp2 attach="fog" args={['#bad9f2', 0.0012]} />
      <Sky sunPosition={[-120, 42, -90]} turbidity={3.5} rayleigh={1.1} mieCoefficient={0.004} />

      <hemisphereLight args={['#cfe8ff', '#3a5d29', 1.05]} />
      <directionalLight position={[-120, 160, -80]} intensity={1.75} castShadow color="#fff5e0" />
      <directionalLight position={[120, 60, 110]} intensity={0.45} color="#7dd3fc" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[45, 0.4, 30]} receiveShadow>
        <circleGeometry args={[620, 48]} />
        <meshStandardMaterial color="#355c28" roughness={0.95} />
      </mesh>

      <Suspense fallback={null}>
        <RealRaceTrackMesh />
      </Suspense>

      <Suspense fallback={null}>
        <StadiumArchitectureAndCrowd />
      </Suspense>

      <Suspense fallback={null}>
        <PitCrewAnimatedBoxes boxActiveRef={boxActiveRef} />
      </Suspense>

      <Suspense fallback={null}>
        <BroadcastHelicopter />
      </Suspense>

      <Suspense fallback={null}>
        <group ref={carRootRef}>
          <RaceCar3D setup={setup} livery={livery} livePoseRef={carPoseRef} />
        </group>
        <RivalRacePack
          key={livery}
          playerLivery={livery}
          setup={setup}
          paused={paused}
          simSpeed={simSpeed}
          physicsRef={physicsRef}
          boxActiveRef={boxActiveRef}
        />
      </Suspense>
    </>
  );
};
