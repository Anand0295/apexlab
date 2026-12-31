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

interface TreeSlot {
  x: number;
  z: number;
  sc: number;
}

function minDistToApexTrack(x: number, z: number): number {
  let minD2 = Infinity;
  for (let i = 0; i < TRACK_SAMPLES.length; i += 2) {
    const p = TRACK_SAMPLES[i].pos;
    const dx = p.x - x;
    const dz = p.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function makeSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#0a2a57');
  g.addColorStop(0.28, '#1e64ba');
  g.addColorStop(0.46, '#70baf0');
  g.addColorStop(0.53, '#dff0ff');
  g.addColorStop(0.58, '#f6dfb2');
  g.addColorStop(1.0, '#274226');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 40; i++) {
    const cx = (i * 173 + 47) % 1024;
    const cy = 138 + ((i * 61) % 102);
    const rx = 55 + ((i * 23) % 72);
    const ry = 12 + ((i * 11) % 15);
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255,255,255,0.42)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const sg = ctx.createRadialGradient(210, 185, 6, 210, 185, 110);
  sg.addColorStop(0, 'rgba(255,252,230,1)');
  sg.addColorStop(0.2, 'rgba(255,236,170,0.65)');
  sg.addColorStop(1, 'rgba(255,210,120,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(90, 65, 240, 240);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2b4d22';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(74, 128, 44, 0.14)' : 'rgba(24, 48, 18, 0.14)';
    ctx.fillRect(0, y, 512, 32);
  }
  for (let i = 0; i < 6500; i++) {
    const gx = (i * 197 + 13) % 512;
    const gy = (i * 311 + 29) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116,158,68,0.18)' : 'rgba(18,38,14,0.2)';
    ctx.fillRect(gx, gy, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTex(text: string, bg: string, fg: string, accent: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 86, 512, 10);
  ctx.fillStyle = fg;
  ctx.font = '900 40px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  const drsLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const crowdInstRef = useRef<THREE.InstancedMesh>(null);
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownRef = useRef<THREE.InstancedMesh>(null);
  const chopperRef = useRef<THREE.Group>(null);
  const rotorRef = useRef<THREE.Mesh>(null);

  const carPoseRef = useRef<CarLivePose>({
    speedMs: 65,
    brakePct: 0,
    pitchRad: 0,
    rollRad: 0,
    steerRad: 0,
    drsActive: false,
    frontLockup: false,
  });

  const skyTex = useMemo(() => makeSkyTexture(), []);
  const grassTex = useMemo(() => makeGrassTexture(), []);
  const bannerMainTex = useMemo(() => makeBannerTex('APEXLAB GRAND PRIX', '#0f172a', '#ffffff', '#e10600'), []);
  const bannerStandTex = useMemo(() => makeBannerTex('F1 PADDOCK STADIUM', '#111827', '#facc15', '#0284c7'), []);
  const bannerDrsTex = useMemo(() => makeBannerTex('PIRELLI · DRS ZONE', '#18181b', '#facc15', '#e10600'), []);

  const trackGeo = useMemo(() => {
    const n = TRACK_SAMPLES.length;
    const halfW = 5.8;
    const roadPos: number[] = [];
    const apronPos: number[] = [];
    const apronCol: number[] = [];
    const kerbPos: number[] = [];
    const kerbCol: number[] = [];
    const barrierPos: number[] = [];
    const edgeLPts: THREE.Vector3[] = [];
    const edgeRPts: THREE.Vector3[] = [];

    for (let i = 0; i < n; i++) {
      const s0 = TRACK_SAMPLES[i];
      const s1 = TRACK_SAMPLES[(i + 1) % n];

      const p0L = s0.pos.clone().addScaledVector(s0.normal, -halfW);
      const p0R = s0.pos.clone().addScaledVector(s0.normal, halfW);
      const p1L = s1.pos.clone().addScaledVector(s1.normal, -halfW);
      const p1R = s1.pos.clone().addScaledVector(s1.normal, halfW);

      roadPos.push(
        p0L.x, p0L.y + 0.02, p0L.z, p0R.x, p0R.y + 0.02, p0R.z, p1L.x, p1L.y + 0.02, p1L.z,
        p0R.x, p0R.y + 0.02, p0R.z, p1R.x, p1R.y + 0.02, p1R.z, p1L.x, p1L.y + 0.02, p1L.z
      );

      edgeLPts.push(s0.pos.clone().addScaledVector(s0.normal, -(halfW - 0.16)).add(new THREE.Vector3(0, 0.04, 0)));
      edgeRPts.push(s0.pos.clone().addScaledVector(s0.normal, halfW - 0.16).add(new THREE.Vector3(0, 0.04, 0)));

      // FIA Gravel Traps & Painted Blue Runoff Aprons
      const isCorner = s0.absCurvature > 0.0038;
      const apMult = isCorner ? 2.45 : 1.55;
      const a0L = s0.pos.clone().addScaledVector(s0.normal, -halfW * apMult);
      const a0R = s0.pos.clone().addScaledVector(s0.normal, halfW * apMult);
      const a1L = s1.pos.clone().addScaledVector(s1.normal, -halfW * apMult);
      const a1R = s1.pos.clone().addScaledVector(s1.normal, halfW * apMult);
      apronPos.push(
        a0L.x, a0L.y - 0.04, a0L.z, a0R.x, a0R.y - 0.04, a0R.z, a1L.x, a1L.y - 0.04, a1L.z,
        a0R.x, a0R.y - 0.04, a0R.z, a1R.x, a1R.y - 0.04, a1R.z, a1L.x, a1L.y - 0.04, a1L.z
      );
      const ac = new THREE.Color(s0.absCurvature > 0.0055 ? '#b89f74' : '#1f3d68');
      for (let v = 0; v < 6; v++) apronCol.push(ac.r, ac.g, ac.b);

      if (isCorner) {
        const isRed = i % 2 === 0;
        const c = new THREE.Color(isRed ? '#e10600' : '#f8fafc');
        const kOuterOffset = s0.curvature > 0 ? -halfW : halfW;
        const dirSign = s0.curvature > 0 ? -1 : 1;
        const k0A = s0.pos.clone().addScaledVector(s0.normal, kOuterOffset);
        const k0B = s0.pos.clone().addScaledVector(s0.normal, kOuterOffset + dirSign * 1.1);
        const k1A = s1.pos.clone().addScaledVector(s1.normal, kOuterOffset);
        const k1B = s1.pos.clone().addScaledVector(s1.normal, kOuterOffset + dirSign * 1.1);

        kerbPos.push(
          k0A.x, k0A.y + 0.045, k0A.z, k0B.x, k0B.y + 0.045, k0B.z, k1A.x, k1A.y + 0.045, k1A.z,
          k0B.x, k0B.y + 0.045, k0B.z, k1B.x, k1B.y + 0.045, k1B.z, k1A.x, k1A.y + 0.045, k1A.z
        );
        for (let v = 0; v < 6; v++) kerbCol.push(c.r, c.g, c.b);

        const wallOff = -dirSign * (halfW * apMult * 0.96);
        const w0 = s0.pos.clone().addScaledVector(s0.normal, wallOff);
        const w1 = s1.pos.clone().addScaledVector(s1.normal, wallOff);
        barrierPos.push(
          w0.x, w0.y, w0.z, w0.x, w0.y + 1.35, w0.z, w1.x, w1.y, w1.z,
          w0.x, w0.y + 1.35, w0.z, w1.x, w1.y + 1.35, w1.z, w1.x, w1.y, w1.z
        );
      }
    }
    edgeLPts.push(edgeLPts[0]);
    edgeRPts.push(edgeRPts[0]);

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    rGeo.computeVertexNormals();

    const aGeo = new THREE.BufferGeometry();
    aGeo.setAttribute('position', new THREE.Float32BufferAttribute(apronPos, 3));
    aGeo.setAttribute('color', new THREE.Float32BufferAttribute(apronCol, 3));
    aGeo.computeVertexNormals();

    const kGeo = new THREE.BufferGeometry();
    kGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3));
    kGeo.setAttribute('color', new THREE.Float32BufferAttribute(kerbCol, 3));
    kGeo.computeVertexNormals();

    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(barrierPos, 3));
    bGeo.computeVertexNormals();

    return {
      rGeo,
      aGeo,
      kGeo,
      bGeo,
      edgeLGeo: new THREE.BufferGeometry().setFromPoints(edgeLPts),
      edgeRGeo: new THREE.BufferGeometry().setFromPoints(edgeRPts),
    };
  }, []);

  // Grandstands, crowd slots, pit complex, floodlights, mountain ring & trees
  const stadiumLayout = useMemo(() => {
    const s0 = TRACK_SAMPLES[0];
    const s0Rot = Math.atan2(s0.tangent.x, s0.tangent.z);

    // Braking boards
    const boards: { pos: THREE.Vector3; rotY: number; color: string }[] = [];
    [0.125, 0.135, 0.145, 0.655, 0.665, 0.675].forEach((uMark, idx) => {
      const sp = sampleTrackAt(uMark);
      boards.push({
        pos: sp.pos.clone().addScaledVector(sp.normal, -6.9),
        rotY: Math.atan2(sp.tangent.x, sp.tangent.z),
        color: idx % 3 === 2 ? '#e10600' : '#f8fafc',
      });
    });

    // Pit complex along main straight infield (negative normal = +X side)
    const pitMid = sampleTrackAt(0.055);
    const pitPos = pitMid.pos.clone().addScaledVector(pitMid.normal, -14.5);
    const pitRotY = Math.atan2(pitMid.tangent.x, pitMid.tangent.z);

    const drsSample = sampleTrackAt(0.085);
    const drsRotY = Math.atan2(drsSample.tangent.x, drsSample.tangent.z);

    // Place 5 multi-tier Grandstands facing clear straight & corner sectors
    const stands: { x: number; y: number; z: number; yaw: number; len: number; tiers: number }[] = [];
    const crowd: CrowdSlot[] = [];
    [
      { u: 0.055, side: 1, dist: 23, len: 68, tiers: 8 },   // Main Grandstand across Pit Lane
      { u: 0.185, side: -1, dist: 24, len: 46, tiers: 7 },  // Turn 1 Hairpin Stadium
      { u: 0.59, side: 1, dist: 23, len: 48, tiers: 7 },    // Back Straight Grandstand
      { u: 0.70, side: 1, dist: 24, len: 44, tiers: 7 },    // Turn 6 Hairpin Stand
      { u: 0.91, side: 1, dist: 23, len: 46, tiers: 7 },    // Final Corner Stand
    ].forEach((spec) => {
      const sp = sampleTrackAt(spec.u);
      const sx = sp.pos.x + sp.normal.x * spec.side * spec.dist;
      const sz = sp.pos.z + sp.normal.z * spec.side * spec.dist;
      if (minDistToApexTrack(sx, sz) < 16) return;

      const yaw = Math.atan2(-sp.normal.x * spec.side, -sp.normal.z * spec.side);
      stands.push({ x: sx, y: sp.pos.y, z: sz, yaw, len: spec.len, tiers: spec.tiers });

      const depth = spec.tiers * 1.5;
      for (let t = 0; t < spec.tiers; t++) {
        const ty = 0.75 + t * 1.1;
        const tz = depth * 0.5 - 0.95 - t * 1.42;
        for (let ox = -spec.len * 0.47; ox <= spec.len * 0.47; ox += 1.25) {
          if (Math.abs(Math.round(ox * 5 + t * 11)) % 12 === 0) continue;
          const wx = sx + Math.cos(-yaw) * ox + Math.sin(yaw) * tz;
          const wz = sz + Math.sin(-yaw) * ox + Math.cos(yaw) * tz;
          crowd.push({ x: wx, y: sp.pos.y + ty + 0.55, z: wz, phase: ox * 0.35 + t * 0.8 });
        }
      }
    });

    // Floodlights around circuit
    const lights: { x: number; y: number; z: number; tx: number; tz: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const sp = sampleTrackAt(i / 12);
      const sign = i % 2 === 0 ? 1 : -1;
      const lx = sp.pos.x + sp.normal.x * sign * 30;
      const lz = sp.pos.z + sp.normal.z * sign * 30;
      if (minDistToApexTrack(lx, lz) < 17) continue;
      lights.push({ x: lx, y: sp.pos.y, z: lz, tx: sp.pos.x, tz: sp.pos.z });
    }

    // Perimeter Earth Trees (Instanced)
    const trees: TreeSlot[] = [];
    for (let i = 0; i < 420; i++) {
      const ang = (i * 2.39996) % 6.283;
      const rad = 60 + ((i * 53) % 340);
      const tx = 125 + Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      if (minDistToApexTrack(tx, tz) < 20) continue;
      if (stands.some((st) => Math.hypot(st.x - tx, st.z - tz) < 26)) continue;
      trees.push({ x: tx, z: tz, sc: 0.9 + (i % 5) * 0.32 });
    }

    // Distant Rolling Earth Mountain Ring
    const mountains: { x: number; z: number; sx: number; sy: number; rot: number; dark: boolean }[] = [];
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const r = 460 + (i % 4) * 38;
      mountains.push({
        x: 125 + Math.cos(ang) * r,
        z: Math.sin(ang) * r,
        sx: 1.4 + ((i * 7) % 5) * 0.35,
        sy: 0.8 + ((i * 11) % 6) * 0.3,
        rot: ang + i * 0.35,
        dark: i % 2 === 0,
      });
    }

    return {
      s0Pos: s0.pos.clone(),
      s0Rot,
      boards,
      pitPos,
      pitRotY,
      drsPos: drsSample.pos.clone(),
      drsRotY,
      stands,
      crowd,
      lights,
      trees,
      mountains,
    };
  }, []);

  // Populate Instanced Crowd & Trees once on mount
  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (crowdInstRef.current && stadiumLayout.crowd.length) {
      const inst = crowdInstRef.current;
      const colors = [
        new THREE.Color('#e10600'),
        new THREE.Color('#ff8000'),
        new THREE.Color('#1d4ed8'),
        new THREE.Color('#f8fafc'),
        new THREE.Color('#14b8a6'),
        new THREE.Color('#facc15'),
      ];
      stadiumLayout.crowd.forEach((sl, i) => {
        dummy.position.set(sl.x, sl.y, sl.z);
        dummy.rotation.set(0, (i * 0.7) % 6.28, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, colors[i % colors.length]);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }

    if (treeTrunkRef.current && treeCrownRef.current && stadiumLayout.trees.length) {
      const leafCols = [new THREE.Color('#1f5129'), new THREE.Color('#2a6633'), new THREE.Color('#36753d')];
      stadiumLayout.trees.forEach((t, i) => {
        dummy.position.set(t.x, 1.3 * t.sc - 0.25, t.z);
        dummy.scale.setScalar(t.sc);
        dummy.rotation.set(0, i, 0);
        dummy.updateMatrix();
        treeTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 5.1 * t.sc - 0.25, t.z);
        dummy.updateMatrix();
        treeCrownRef.current!.setMatrixAt(i, dummy.matrix);
        treeCrownRef.current!.setColorAt(i, leafCols[i % leafCols.length]);
      });
      treeTrunkRef.current.instanceMatrix.needsUpdate = true;
      treeCrownRef.current.instanceMatrix.needsUpdate = true;
      if (treeCrownRef.current.instanceColor) treeCrownRef.current.instanceColor.needsUpdate = true;
    }
  }, [stadiumLayout]);

  const roadRoughness = Math.max(0.16, 0.76 - (setup.trackWetness / 100) * 0.6);
  const roadColor = setup.trackWetness > 25 ? '#181e28' : '#242933';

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

    // Helicopter circling stadium
    const tClock = state.clock.elapsedTime;
    if (chopperRef.current) {
      const hAng = tClock * 0.14;
      chopperRef.current.position.set(125 + Math.cos(hAng) * 145, 68 + Math.sin(tClock * 0.8) * 3, Math.sin(hAng) * 145);
      chopperRef.current.rotation.y = -hAng;
    }
    if (rotorRef.current) {
      rotorRef.current.rotation.y += dt * 28;
    }

    // Animated spectators cheering (~30 Hz)
    crowdTickRef.current += dt;
    if (crowdInstRef.current && crowdTickRef.current > 0.035) {
      crowdTickRef.current = 0;
      const slots = stadiumLayout.crowd;
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        const hop = Math.max(0, Math.sin(tClock * 5.5 + sl.phase)) * 0.16;
        crowdDummy.position.set(sl.x, sl.y + hop, sl.z);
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

    if (drsLedMatRef.current) {
      drsLedMatRef.current.emissiveIntensity = st.drsActive ? 2.6 : 0.35;
    }

    const pose = interpolateTrackPose(st.u);
    const aheadPose = interpolateTrackPose(st.u + 14 / TRACK_LENGTH_M);

    if (carRootRef.current) {
      carRootRef.current.position.copy(pose.pos);
      carRootRef.current.position.y += 0.03;
      lookTargetVec.copy(pose.pos).addScaledVector(pose.tangent, 10);
      carRootRef.current.lookAt(lookTargetVec.x, pose.pos.y + 0.03, lookTargetVec.z);
    }

    if (cameraMode === 'chase') {
      desiredCamPos
        .copy(pose.pos)
        .addScaledVector(pose.tangent, -6.4)
        .add(new THREE.Vector3(0, 2.15, 0));
      camera.position.lerp(desiredCamPos, 0.28);
      lookTargetVec.copy(aheadPose.pos).add(new THREE.Vector3(0, 0.72, 0));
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
      desiredCamPos.set(nearEnd ? 245 : -24, 11.5, nearEnd ? -120 : 120);
      camera.position.lerp(desiredCamPos, 0.08);
      lookTargetVec.copy(pose.pos).add(new THREE.Vector3(0, 0.8, 0));
      camera.lookAt(lookTargetVec);
    }
  });

  return (
    <>
      <color attach="background" args={['#8ec5ef']} />
      <fogExp2 attach="fog" args={['#bad9f2', 0.0012]} />

      <hemisphereLight args={['#bfe3ff', '#3b5c2b', 0.95]} />
      <directionalLight position={[-140, 180, -100]} intensity={1.8} castShadow color="#fff5e0" />
      <directionalLight position={[120, 60, 110]} intensity={0.45} color="#7dd3fc" />

      {/* Sky Dome with Golden-Hour Sun & Clouds */}
      <mesh position={[125, 0, 0]} rotation={[0, Math.PI * 0.25, 0]}>
        <sphereGeometry args={[760, 32, 20]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} fog={false} />
      </mesh>

      {/* Lush Earth Turf Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[125, -0.32, 0]} receiveShadow>
        <circleGeometry args={[720, 64]} />
        <meshStandardMaterial map={grassTex} roughness={0.94} />
      </mesh>

      {/* Distant Mountain Backdrop Ring */}
      {stadiumLayout.mountains.map((m, mi) => (
        <mesh key={mi} position={[m.x, 15 * m.sy - 2, m.z]} scale={[m.sx, m.sy, m.sx * 0.9]} rotation={[0, m.rot, 0]}>
          <coneGeometry args={[52, 42, 7]} />
          <meshStandardMaterial color={m.dark ? '#2d4834' : '#3b5941'} roughness={0.95} flatShading />
        </mesh>
      ))}

      {/* Broadcast Helicopter */}
      <group ref={chopperRef} position={[125, 68, 0]}>
        <mesh>
          <boxGeometry args={[2.0, 1.2, 5.0]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.25, -3.8]}>
          <boxGeometry args={[0.45, 0.55, 3.8]} />
          <meshStandardMaterial color="#e10600" />
        </mesh>
        <mesh ref={rotorRef} position={[0, 0.9, 0]}>
          <boxGeometry args={[8.5, 0.1, 0.36]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      </group>

      {/* FIA Gravel Traps & Painted Runoff */}
      <mesh geometry={trackGeo.aGeo} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} side={THREE.DoubleSide} />
      </mesh>

      {/* Circuit Asphalt */}
      <mesh geometry={trackGeo.rGeo} receiveShadow>
        <meshStandardMaterial color={roadColor} roughness={roadRoughness} metalness={0.18} side={THREE.DoubleSide} />
      </mesh>

      {/* Apex Kerbs */}
      <mesh geometry={trackGeo.kGeo}>
        <meshStandardMaterial vertexColors roughness={0.55} side={THREE.DoubleSide} />
      </mesh>

      {/* Safety Corner Barriers */}
      <mesh geometry={trackGeo.bGeo}>
        <meshStandardMaterial color="#e2e8f0" roughness={0.65} metalness={0.25} side={THREE.DoubleSide} />
      </mesh>

      {/* White Track Limit Lines */}
      <primitive object={new THREE.Line(trackGeo.edgeLGeo, new THREE.LineBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.72 }))} />
      <primitive object={new THREE.Line(trackGeo.edgeRGeo, new THREE.LineBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.72 }))} />

      {/* Multi-Tier Covered Grandstands */}
      {stadiumLayout.stands.map((st, si) => {
        const depth = st.tiers * 1.5;
        const topH = st.tiers * 1.1;
        return (
          <group key={si} position={[st.x, st.y, st.z]} rotation={[0, st.yaw, 0]}>
            <mesh position={[0, (topH + 1.5) * 0.5, -depth * 0.5]}>
              <boxGeometry args={[st.len, topH + 1.5, 0.8]} />
              <meshStandardMaterial color="#334155" roughness={0.85} />
            </mesh>
            {Array.from({ length: st.tiers }).map((_, ti) => {
              const ty = 0.75 + ti * 1.1;
              const tz = depth * 0.5 - 0.95 - ti * 1.42;
              return (
                <mesh key={ti} position={[0, ty * 0.5 + 0.1, tz]}>
                  <boxGeometry args={[st.len, 1.1, 1.42]} />
                  <meshStandardMaterial color="#1e293b" roughness={0.8} />
                </mesh>
              );
            })}
            <mesh position={[0, topH + 3.4, 0.4]} rotation={[0.14, 0, 0]}>
              <boxGeometry args={[st.len + 1.6, 0.45, depth + 3.4]} />
              <meshStandardMaterial color="#f1f5f9" roughness={0.45} metalness={0.2} />
            </mesh>
            <mesh position={[0, topH + 2.55, depth * 0.5 + 1.6]}>
              <boxGeometry args={[st.len, 1.35, 0.2]} />
              <meshStandardMaterial map={si % 2 === 0 ? bannerStandTex : bannerMainTex} />
            </mesh>
          </group>
        );
      })}

      {/* Instanced Spectators */}
      <instancedMesh ref={crowdInstRef} args={[undefined, undefined, Math.max(1, stadiumLayout.crowd.length)]}>
        <cylinderGeometry args={[0.24, 0.3, 0.78, 6]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>

      {/* Instanced Perimeter Pine Trees */}
      <instancedMesh ref={treeTrunkRef} args={[undefined, undefined, Math.max(1, stadiumLayout.trees.length)]}>
        <cylinderGeometry args={[0.3, 0.45, 2.8, 6]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={treeCrownRef} args={[undefined, undefined, Math.max(1, stadiumLayout.trees.length)]}>
        <coneGeometry args={[2.3, 6.8, 7]} />
        <meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>

      {/* Stadium Floodlight Pylons */}
      {stadiumLayout.lights.map((l, li) => (
        <group key={li} position={[l.x, l.y, l.z]}>
          <mesh position={[0, 12, 0]}>
            <cylinderGeometry args={[0.28, 0.48, 24, 8]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 24.2, 0]}>
            <boxGeometry args={[4.6, 1.6, 0.8]} />
            <meshBasicMaterial color="#fffbeb" />
          </mesh>
        </group>
      ))}

      {/* Pit-Lane Complex & 4 Team Garages along Main Straight */}
      <group position={stadiumLayout.pitPos} rotation={[0, stadiumLayout.pitRotY, 0]}>
        <mesh position={[6.5, 0.04, 0]}>
          <boxGeometry args={[6.0, 0.08, 76]} />
          <meshStandardMaterial color="#1e2430" roughness={0.78} />
        </mesh>
        <mesh position={[0, 2.9, 0]}>
          <boxGeometry args={[9.0, 5.8, 72]} />
          <meshStandardMaterial color="#151923" roughness={0.65} />
        </mesh>
        <mesh position={[0.4, 4.6, 0]}>
          <boxGeometry args={[9.4, 2.1, 71]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.75} roughness={0.18} transparent opacity={0.72} />
        </mesh>
        {['#1d4ed8', '#14b8a6', '#ff8000', '#005aff'].map((col, ti) => (
          <mesh key={ti} position={[4.58, 1.4, -24 + ti * 16]}>
            <boxGeometry args={[0.25, 2.6, 13.5]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.25} />
          </mesh>
        ))}
      </group>

      {/* Start / Finish Gantry & Starting Light Pods */}
      <group position={stadiumLayout.s0Pos} rotation={[0, stadiumLayout.s0Rot, 0]}>
        {[-6.4, 6.4].map((gx) => (
          <mesh key={gx} position={[gx, 3.2, 0]}>
            <boxGeometry args={[0.55, 6.4, 0.55]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        ))}
        <mesh position={[0, 5.9, 0]}>
          <boxGeometry args={[13.6, 1.35, 0.75]} />
          <meshStandardMaterial map={bannerMainTex} />
        </mesh>
        {[-3, -1.5, 0, 1.5, 3].map((lx) => (
          <mesh key={lx} position={[lx, 4.9, 0]}>
            <sphereGeometry args={[0.22, 8, 8]} />
            <meshStandardMaterial color="#ff1111" emissive="#ff1111" emissiveIntensity={1.9} />
          </mesh>
        ))}
      </group>

      {/* DRS Sponsor Bridge */}
      <group position={stadiumLayout.drsPos} rotation={[0, stadiumLayout.drsRotY, 0]}>
        {[-6.4, 6.4].map((gx) => (
          <mesh key={gx} position={[gx, 2.8, 0]}>
            <boxGeometry args={[0.4, 5.6, 0.4]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        ))}
        <mesh position={[0, 5.2, 0]}>
          <boxGeometry args={[13.2, 1.05, 0.55]} />
          <meshStandardMaterial map={bannerDrsTex} />
        </mesh>
        <mesh position={[0, 4.45, 0]}>
          <boxGeometry args={[12.8, 0.25, 0.25]} />
          <meshStandardMaterial
            ref={drsLedMatRef}
            color="#22c55e"
            emissive="#22c55e"
            emissiveIntensity={0.4}
          />
        </mesh>
      </group>

      {/* Braking Distance Marker Boards */}
      {stadiumLayout.boards.map((b, i) => (
        <mesh key={i} position={[b.pos.x, b.pos.y + 0.95, b.pos.z]} rotation={[0, b.rotY, 0]}>
          <boxGeometry args={[0.14, 1.05, 1.45]} />
          <meshStandardMaterial color={b.color} emissive={b.color} emissiveIntensity={0.18} />
        </mesh>
      ))}

      {/* Downloaded Internet 3D F1 Race Car */}
      <group ref={carRootRef}>
        <RaceCar3D setup={setup} livery={livery} livePoseRef={carPoseRef} />
      </group>
    </>
  );
};
