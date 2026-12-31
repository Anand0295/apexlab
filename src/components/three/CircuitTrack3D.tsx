import { Sky, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { stepRealTimeCar } from '../../sim/physicsModel';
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
  grandstandSmall: './models/world/grandStandCovered.glb',
  paddock: './models/world/kit_f1_paddock.glb',
  gantry: './models/world/kit_fia_gantry.glb',
  lightsArch: './models/world/overheadLights.glb',
  floodlight: './models/world/kit_floodlight_tower.glb',
  tireBarrier: './models/world/kit_tire_barrier.glb',
  flagCheckers: './models/world/kenney_flagCheckers.glb',
  alpine: './models/world/scenery_alpine_peak.glb',
  pine: './models/world/scenery_pine_tree.glb',
  chopper: './models/world/bell_429_helicopter.glb',
  spectator: './models/world/football_spectator.glb',
} as const;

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
  const chopperRef = useRef<THREE.Group>(null);
  const crowdInstRef = useRef<THREE.InstancedMesh>(null);

  const raceTrackGltf = useGLTF(WORLD_URLS.track);
  const grandstandGltf = useGLTF(WORLD_URLS.grandstand);
  const paddockGltf = useGLTF(WORLD_URLS.paddock);
  const gantryGltf = useGLTF(WORLD_URLS.gantry);
  const lightsArchGltf = useGLTF(WORLD_URLS.lightsArch);
  const floodlightGltf = useGLTF(WORLD_URLS.floodlight);
  const tireBarrierGltf = useGLTF(WORLD_URLS.tireBarrier);
  const flagGltf = useGLTF(WORLD_URLS.flagCheckers);
  const alpineGltf = useGLTF(WORLD_URLS.alpine);
  const pineGltf = useGLTF(WORLD_URLS.pine);
  const chopperGltf = useGLTF(WORLD_URLS.chopper);
  const spectatorGltf = useGLTF(WORLD_URLS.spectator);

  const carPoseRef = useRef<CarLivePose>({
    speedMs: 65,
    brakePct: 0,
    pitchRad: 0,
    rollRad: 0,
    steerRad: 0,
    drsActive: false,
    frontLockup: false,
  });

  // Prepare complete RaceTrack.glb circuit scene at true 1:1 track scale (x100 from 0.01 node scale)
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

  // Extract first Mesh Geometry + Material from spectator.glb for 60 FPS instanced crowd
  const spectatorAsset = useMemo(() => {
    let geo: THREE.BufferGeometry | null = null;
    spectatorGltf.scene.traverse((obj) => {
      if (!geo && (obj as THREE.Mesh).isMesh) {
        geo = (obj as THREE.Mesh).geometry;
      }
    });
    return geo;
  }, [spectatorGltf.scene]);

  // Compute clearance-checked GLB placements around the downloaded RaceTrack.glb circuit
  const worldObjects = useMemo(() => {
    const propsGroup: THREE.Object3D[] = [];
    const crowdSlots: CrowdSlot[] = [];

    // 1. FIA Start/Finish Gantry + 5-Red-Lights Arch at Start/Finish (u = 0)
    const s0 = TRACK_SAMPLES[0];
    const gantry = groundGlbClone(gantryGltf.scene, 0.72);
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

    // 2. Real F1 Paddock Complex along Main Straight pit zone
    const pMid = sampleTrackAt(0.015);
    const paddock = groundGlbClone(paddockGltf.scene, 0.85);
    paddock.position.x = pMid.pos.x + pMid.normal.x * 24;
    paddock.position.z = pMid.pos.z + pMid.normal.z * 24;
    paddock.rotation.y = Math.atan2(pMid.tangent.x, pMid.tangent.z) + Math.PI / 2;
    if (minDistToTrack(paddock.position.x, paddock.position.z) >= 16) {
      propsGroup.push(paddock);
    }

    // 3. Real Covered VIP Grandstands filled with instanced 3D Spectators from football_spectator.glb
    const standSpots = [
      { u: 0.04, side: -1, dist: 24 },
      { u: 0.19, side: 1, dist: 24 },
      { u: 0.34, side: -1, dist: 24 },
      { u: 0.56, side: 1, dist: 24 },
      { u: 0.82, side: 1, dist: 24 },
    ];
    const placedStands: { x: number; z: number }[] = [];
    standSpots.forEach((sp) => {
      const s = sampleTrackAt(sp.u);
      const sx = s.pos.x + s.normal.x * sp.side * sp.dist;
      const sz = s.pos.z + s.normal.z * sp.side * sp.dist;
      if (minDistToTrack(sx, sz) < 16) return;
      if (placedStands.some((p) => Math.hypot(p.x - sx, p.z - sz) < 38)) return;

      const yaw = Math.atan2(-s.normal.x * sp.side, -s.normal.z * sp.side);
      const gs = groundGlbClone(grandstandGltf.scene, 0.95);
      gs.position.x = sx;
      gs.position.z = sz;
      gs.rotation.y = yaw;
      propsGroup.push(gs);
      placedStands.push({ x: sx, z: sz });

      // Seat football_spectator.glb figures right on kit_vip_grandstand.glb GS_Seats rows!
      for (let tier = 0; tier < 6; tier++) {
        const ly = 3.25 + tier * 1.05;
        const lz = 4.6 - tier * 1.48;
        for (let lx = -17.5; lx <= 17.5; lx += 1.45) {
          if (Math.abs(Math.round(lx * 7 + tier * 13)) % 9 === 0) continue;
          const wx = sx + (Math.cos(yaw) * lx + Math.sin(yaw) * lz) * 0.95;
          const wz = sz + (-Math.sin(yaw) * lx + Math.cos(yaw) * lz) * 0.95;
          crowdSlots.push({ x: wx, y: 0.35 + (ly + 2.5) * 0.95, z: wz, phase: lx * 0.4 + tier });
        }
      }
    });

    // 4. Real Stadium Floodlight Towers + Checkered Flags + Tire Barriers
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
      const bx = s.pos.x + s.normal.x * 9.5;
      const bz = s.pos.z + s.normal.z * 9.5;
      const tb = groundGlbClone(tireBarrierGltf.scene, 2.2);
      tb.position.x = bx;
      tb.position.z = bz;
      propsGroup.push(tb);
    });

    [-10, 10].forEach((off) => {
      const fl = groundGlbClone(flagGltf.scene, 3.6);
      fl.position.set(s0.pos.x + s0.normal.x * off, 0.4, s0.pos.z + s0.normal.z * off);
      propsGroup.push(fl);
    });

    // 5. Real Sculpted Pine Trees around perimeter & Alpine Mountain Peaks ringing the Earth Horizon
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
      const peak = groundGlbClone(alpineGltf.scene, 2.6 + (i % 4) * 0.5);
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

  const chopperModel = useMemo(() => {
    const c = chopperGltf.scene.clone(true);
    c.scale.setScalar(0.55);
    c.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) m.castShadow = true;
    });
    return c;
  }, [chopperGltf.scene]);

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

  const lookTargetVec = useMemo(() => new THREE.Vector3(), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(), []);
  const crowdDummy = useMemo(() => new THREE.Object3D(), []);
  const crowdTickRef = useRef(0);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = physicsRef.current;

    if (!paused) {
      for (let i = 0; i < simSpeed; i++) {
        stepRealTimeCar(st, dt, setup);
      }
    }

    const tClock = state.clock.elapsedTime;
    if (chopperRef.current) {
      const hAng = tClock * 0.14;
      chopperRef.current.position.set(45 + Math.cos(hAng) * 140, 56 + Math.sin(tClock * 0.8) * 3, 30 + Math.sin(hAng) * 140);
      chopperRef.current.rotation.y = -hAng + Math.PI;
    }

    crowdTickRef.current += dt;
    if (crowdInstRef.current && worldObjects.crowdSlots.length && crowdTickRef.current > 0.04) {
      crowdTickRef.current = 0;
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

    carPoseRef.current.speedMs = st.speedMs;
    carPoseRef.current.brakePct = st.brakePct;
    carPoseRef.current.pitchRad = st.pitchRad;
    carPoseRef.current.rollRad = st.rollRad;
    carPoseRef.current.steerRad = st.steerRad;
    carPoseRef.current.drsActive = st.drsActive;
    carPoseRef.current.frontLockup = st.frontLockup;

    const pose = interpolateTrackPose(st.u);
    const aheadPose = interpolateTrackPose(st.u + 14 / TRACK_LENGTH_M);

    if (carRootRef.current) {
      carRootRef.current.position.copy(pose.pos);
      carRootRef.current.position.y += 0.02;
      lookTargetVec.copy(pose.pos).addScaledVector(pose.tangent, 10);
      carRootRef.current.lookAt(lookTargetVec.x, pose.pos.y + 0.02, lookTargetVec.z);
    }

    if (cameraMode === 'chase') {
      desiredCamPos
        .copy(pose.pos)
        .addScaledVector(pose.tangent, -7.2)
        .add(new THREE.Vector3(0, 2.35, 0));
      camera.position.lerp(desiredCamPos, 0.28);
      lookTargetVec.copy(aheadPose.pos).add(new THREE.Vector3(0, 0.78, 0));
      camera.lookAt(lookTargetVec);
    } else if (cameraMode === 'onboard') {
      desiredCamPos
        .copy(pose.pos)
        .addScaledVector(pose.tangent, -0.3)
        .add(new THREE.Vector3(0, 1.32, 0));
      camera.position.copy(desiredCamPos);
      lookTargetVec.copy(pose.pos).addScaledVector(pose.tangent, 25).add(new THREE.Vector3(0, 0.72, 0));
      camera.lookAt(lookTargetVec);
    } else if (cameraMode === 'heli') {
      desiredCamPos.set(pose.pos.x + 26, pose.pos.y + 48, pose.pos.z + 26);
      camera.position.lerp(desiredCamPos, 0.08);
      camera.lookAt(pose.pos);
    } else {
      const nearEnd = st.u > 0.45 && st.u < 0.85;
      desiredCamPos.set(nearEnd ? -85 : 155, 11.5, nearEnd ? 50 : 120);
      camera.position.lerp(desiredCamPos, 0.08);
      lookTargetVec.copy(pose.pos).add(new THREE.Vector3(0, 0.8, 0));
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

      {/* Outer Earth Ground extending beyond RaceTrack.glb apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[45, 0.4, 30]} receiveShadow>
        <circleGeometry args={[620, 48]} />
        <meshStandardMaterial color="#355c28" roughness={0.95} />
      </mesh>

      {/* Complete Downloaded 3D Grand Prix Circuit GLB */}
      <primitive object={circuitModel} />

      {/* Downloaded Stadium, Paddock, FIA Gantry, Lights, Barriers, Trees & Mountain GLBs */}
      {worldObjects.propsGroup.map((obj, idx) => (
        <primitive key={idx} object={obj} />
      ))}

      {/* Real 3D Spectator Crowd GLBs Instanced inside Grandstands */}
      {spectatorAsset && worldObjects.crowdSlots.length > 0 && (
        <instancedMesh
          ref={crowdInstRef}
          args={[spectatorAsset, undefined, worldObjects.crowdSlots.length]}
        >
          <meshStandardMaterial roughness={0.8} />
        </instancedMesh>
      )}

      {/* Downloaded Bell 429 Broadcast Helicopter GLB */}
      <group ref={chopperRef} position={[45, 56, 30]}>
        <primitive object={chopperModel} />
      </group>

      {/* Downloaded Internet 3D F1 Race Car */}
      <group ref={carRootRef}>
        <RaceCar3D setup={setup} livery={livery} livePoseRef={carPoseRef} />
      </group>
    </>
  );
};
