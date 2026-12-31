import { useFrame, useThree } from '@react-three/fiber';
import React, { useMemo, useRef } from 'react';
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
  const carPoseRef = useRef<CarLivePose>({
    speedMs: 65,
    brakePct: 0,
    pitchRad: 0,
    rollRad: 0,
    steerRad: 0,
    drsActive: false,
    frontLockup: false,
  });

  const trackGeo = useMemo(() => {
    const n = TRACK_SAMPLES.length;
    const halfW = 5.8;
    const roadPos: number[] = [];
    const kerbPos: number[] = [];
    const kerbCol: number[] = [];
    const barrierPos: number[] = [];

    for (let i = 0; i < n; i++) {
      const s0 = TRACK_SAMPLES[i];
      const s1 = TRACK_SAMPLES[(i + 1) % n];

      const p0L = s0.pos.clone().addScaledVector(s0.normal, -halfW);
      const p0R = s0.pos.clone().addScaledVector(s0.normal, halfW);
      const p1L = s1.pos.clone().addScaledVector(s1.normal, -halfW);
      const p1R = s1.pos.clone().addScaledVector(s1.normal, halfW);

      roadPos.push(
        p0L.x, p0L.y, p0L.z, p0R.x, p0R.y, p0R.z, p1L.x, p1L.y, p1L.z,
        p0R.x, p0R.y, p0R.z, p1R.x, p1R.y, p1R.z, p1L.x, p1L.y, p1L.z
      );

      // Apex kerbs & outer runoff barrier walls at corners
      if (s0.absCurvature > 0.0045) {
        const isRed = i % 2 === 0;
        const c = new THREE.Color(isRed ? '#e11d48' : '#f8fafc');
        const kOuterOffset = s0.curvature > 0 ? -halfW : halfW;
        const dirSign = s0.curvature > 0 ? -1 : 1;
        const k0A = s0.pos.clone().addScaledVector(s0.normal, kOuterOffset);
        const k0B = s0.pos.clone().addScaledVector(s0.normal, kOuterOffset + dirSign * 0.95);
        const k1A = s1.pos.clone().addScaledVector(s1.normal, kOuterOffset);
        const k1B = s1.pos.clone().addScaledVector(s1.normal, kOuterOffset + dirSign * 0.95);

        kerbPos.push(
          k0A.x, k0A.y + 0.03, k0A.z, k0B.x, k0B.y + 0.03, k0B.z, k1A.x, k1A.y + 0.03, k1A.z,
          k0B.x, k0B.y + 0.03, k0B.z, k1B.x, k1B.y + 0.03, k1B.z, k1A.x, k1A.y + 0.03, k1A.z
        );
        for (let v = 0; v < 6; v++) kerbCol.push(c.r, c.g, c.b);

        // Low outer safety barrier wall
        const wallOff = -dirSign * (halfW + 3.2);
        const w0 = s0.pos.clone().addScaledVector(s0.normal, wallOff);
        const w1 = s1.pos.clone().addScaledVector(s1.normal, wallOff);
        barrierPos.push(
          w0.x, w0.y, w0.z, w0.x, w0.y + 1.15, w0.z, w1.x, w1.y, w1.z,
          w0.x, w0.y + 1.15, w0.z, w1.x, w1.y + 1.15, w1.z, w1.x, w1.y, w1.z
        );
      }
    }

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    rGeo.computeVertexNormals();

    const kGeo = new THREE.BufferGeometry();
    kGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3));
    kGeo.setAttribute('color', new THREE.Float32BufferAttribute(kerbCol, 3));
    kGeo.computeVertexNormals();

    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(barrierPos, 3));
    bGeo.computeVertexNormals();

    const linePts = [
      ...TRACK_SAMPLES.map((s) => s.pos.clone().add(new THREE.Vector3(0, 0.04, 0))),
      TRACK_SAMPLES[0].pos.clone().add(new THREE.Vector3(0, 0.04, 0)),
    ];
    const centerLineGeo = new THREE.BufferGeometry().setFromPoints(linePts);

    return { rGeo, kGeo, bGeo, centerLineGeo };
  }, []);

  // Start/finish gantry, pit wall & braking marker boards
  const landmarks = useMemo(() => {
    const s0 = TRACK_SAMPLES[0];
    const s0Rot = Math.atan2(s0.tangent.x, s0.tangent.z);

    // Braking boards before Turn 1 (~u=0.145) & Turn 6 (~u=0.675)
    const boards: { pos: THREE.Vector3; rotY: number; color: string }[] = [];
    [0.125, 0.135, 0.145, 0.655, 0.665, 0.675].forEach((uMark, idx) => {
      const sp = sampleTrackAt(uMark);
      const bPos = sp.pos.clone().addScaledVector(sp.normal, -6.9);
      boards.push({
        pos: bPos,
        rotY: Math.atan2(sp.tangent.x, sp.tangent.z),
        color: idx % 3 === 2 ? '#e11d48' : '#f8fafc',
      });
    });

    // Pit-Wall Garage Building along main straight (u = 0.01..0.10)
    const pitMid = sampleTrackAt(0.05);
    const pitPos = pitMid.pos.clone().addScaledVector(pitMid.normal, 12.5);
    const pitRotY = Math.atan2(pitMid.tangent.x, pitMid.tangent.z);

    // DRS Detection Gantry at start of main straight
    const drsSample = sampleTrackAt(0.075);
    const drsRotY = Math.atan2(drsSample.tangent.x, drsSample.tangent.z);

    return { s0Pos: s0.pos.clone(), s0Rot, boards, pitPos, pitRotY, drsPos: drsSample.pos.clone(), drsRotY };
  }, []);

  const roadRoughness = Math.max(0.16, 0.78 - (setup.trackWetness / 100) * 0.6);
  const roadColor = setup.trackWetness > 25 ? '#131720' : '#1a1f28';

  const lookTargetVec = useMemo(() => new THREE.Vector3(), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = physicsRef.current;

    if (!paused) {
      for (let i = 0; i < simSpeed; i++) {
        stepRealTimeCar(st, dt, setup);
      }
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

    // Apex-anticipating smooth broadcast camera modes
    if (cameraMode === 'chase') {
      desiredCamPos
        .copy(pose.pos)
        .addScaledVector(pose.tangent, -10.5)
        .add(new THREE.Vector3(0, 3.4, 0));
      camera.position.lerp(desiredCamPos, 0.14);
      lookTargetVec.copy(aheadPose.pos).add(new THREE.Vector3(0, 0.9, 0));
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
      desiredCamPos.set(nearEnd ? 245 : -24, 9.5, nearEnd ? -120 : 120);
      camera.position.lerp(desiredCamPos, 0.08);
      lookTargetVec.copy(pose.pos).add(new THREE.Vector3(0, 0.8, 0));
      camera.lookAt(lookTargetVec);
    }
  });

  return (
    <>
      <color attach="background" args={['#090b10']} />
      <fog attach="fog" args={['#090b10', 180, 560]} />

      <ambientLight intensity={0.7} />
      <directionalLight position={[120, 180, 90]} intensity={1.55} castShadow />
      <directionalLight position={[-110, 60, -90]} intensity={0.5} color="#38bdf8" />

      {/* Ground Terrain & Pit-Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[120, -0.35, 0]} receiveShadow>
        <planeGeometry args={[1100, 1100]} />
        <meshStandardMaterial color="#0d1016" roughness={0.95} />
      </mesh>
      <gridHelper args={[750, 50, '#1e293b', '#131822']} position={[120, -0.32, 0]} />

      {/* Circuit Asphalt */}
      <mesh geometry={trackGeo.rGeo} receiveShadow>
        <meshStandardMaterial color={roadColor} roughness={roadRoughness} metalness={0.22} side={THREE.DoubleSide} />
      </mesh>

      {/* Apex Kerbs */}
      <mesh geometry={trackGeo.kGeo}>
        <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* Safety Corner Barriers */}
      <mesh geometry={trackGeo.bGeo}>
        <meshStandardMaterial color="#334155" roughness={0.75} side={THREE.DoubleSide} />
      </mesh>

      {/* Center Rubber Line */}
      <primitive object={new THREE.Line(trackGeo.centerLineGeo, new THREE.LineBasicMaterial({ color: '#334155', transparent: true, opacity: 0.45 }))} />

      {/* Pit-Lane Garage Complex alongside Main Straight */}
      <group position={landmarks.pitPos} rotation={[0, landmarks.pitRotY, 0]}>
        <mesh position={[0, 2.2, 0]}>
          <boxGeometry args={[8.5, 4.4, 72]} />
          <meshStandardMaterial color="#151923" roughness={0.7} />
        </mesh>
        <mesh position={[-4.35, 3.8, 0]}>
          <boxGeometry args={[0.3, 0.75, 72]} />
          <meshStandardMaterial color="#e11d48" emissive="#e11d48" emissiveIntensity={0.25} />
        </mesh>
      </group>

      {/* Start / Finish Gantry */}
      <group position={landmarks.s0Pos} rotation={[0, landmarks.s0Rot, 0]}>
        {[-6.4, 6.4].map((gx) => (
          <mesh key={gx} position={[gx, 2.8, 0]}>
            <boxGeometry args={[0.45, 5.6, 0.45]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        ))}
        <mesh position={[0, 5.3, 0]}>
          <boxGeometry args={[13.4, 0.9, 0.65]} />
          <meshStandardMaterial color="#e11d48" emissive="#e11d48" emissiveIntensity={0.35} />
        </mesh>
      </group>

      {/* DRS Zone Light Gantry */}
      <group position={landmarks.drsPos} rotation={[0, landmarks.drsRotY, 0]}>
        {[-6.4, 6.4].map((gx) => (
          <mesh key={gx} position={[gx, 2.4, 0]}>
            <boxGeometry args={[0.3, 4.8, 0.3]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        ))}
        <mesh position={[0, 4.65, 0]}>
          <boxGeometry args={[13.0, 0.45, 0.35]} />
          <meshStandardMaterial
            ref={drsLedMatRef}
            color="#22c55e"
            emissive="#22c55e"
            emissiveIntensity={0.4}
          />
        </mesh>
      </group>

      {/* Braking Distance Marker Boards (150m / 100m / 50m) */}
      {landmarks.boards.map((b, i) => (
        <mesh key={i} position={[b.pos.x, b.pos.y + 0.95, b.pos.z]} rotation={[0, b.rotY, 0]}>
          <boxGeometry args={[0.12, 1.0, 1.4]} />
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
