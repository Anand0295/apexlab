import { Line, OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { computeAeroForces } from '../../sim/physicsModel';
import type { CarSetup, LiveryId, TunnelCameraMode } from '../../sim/types';
import { type CarLivePose, RaceCar3D } from './RaceCar3D';

interface WindTunnel3DProps {
  setup: CarSetup;
  livery: LiveryId;
  windSpeedKmh: number;
  showStreamlines: boolean;
  showSmoke: boolean;
  showForceArrows: boolean;
  cameraMode: TunnelCameraMode;
}

const PARTICLE_COUNT = 420;
const ROAD_BELT_COUNT = 12;

interface ParticleSeed {
  x: number;
  y: number;
  z: number;
  phase: number;
}

function velocityToColor(normSpeed: number, target: THREE.Color) {
  const t = Math.max(0, Math.min(1, (normSpeed - 0.65) / 0.7));
  if (t < 0.35) {
    target.set('#2563eb').lerp(new THREE.Color('#06b6d4'), t / 0.35);
  } else if (t < 0.72) {
    target.set('#06b6d4').lerp(new THREE.Color('#facc15'), (t - 0.35) / 0.37);
  } else {
    target.set('#facc15').lerp(new THREE.Color('#ef4444'), (t - 0.72) / 0.28);
  }
}

export const WindTunnel3D: React.FC<WindTunnel3DProps> = ({
  setup,
  livery,
  windSpeedKmh,
  showStreamlines,
  showSmoke,
  showForceArrows,
  cameraMode,
}) => {
  const { camera } = useThree();
  const instRef = useRef<THREE.InstancedMesh>(null);
  const beltRef = useRef<THREE.InstancedMesh>(null);
  const beltOffsetRef = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);

  // Rolling-road car wheel spin matched to wind speed
  const tunnelPoseRef = useRef<CarLivePose>({
    speedMs: windSpeedKmh / 3.6,
    brakePct: 0,
    pitchRad: 0,
    rollRad: 0,
    steerRad: 0,
    drsActive: false,
    frontLockup: false,
  });

  useEffect(() => {
    tunnelPoseRef.current.speedMs = windSpeedKmh / 3.6;
  }, [windSpeedKmh]);

  useEffect(() => {
    if (cameraMode === 'quarter') {
      camera.position.set(4.5, 2.1, 4.4);
    } else if (cameraMode === 'side') {
      camera.position.set(6.4, 1.25, 0);
    } else if (cameraMode === 'rear') {
      camera.position.set(1.8, 1.65, -5.6);
    } else {
      camera.position.set(0.01, 7.2, 0.2);
    }
    camera.lookAt(0, 0.55, 0);
  }, [cameraMode, camera]);

  const seedsRef = useRef<ParticleSeed[]>(
    Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const lane = (i % 14) / 13;
      const x = (lane - 0.5) * 2.5 + Math.sin(i * 1.7) * 0.12;
      const layer = Math.floor(i / 14) % 6;
      const y = 0.12 + layer * 0.24;
      const z = -5.5 + ((i * 0.37) % 11.0);
      return { x, y, z, phase: (i * 0.618) % 1 };
    })
  );

  const smokeStreamGeo = useMemo(() => new THREE.BoxGeometry(0.032, 0.032, 0.44), []);
  const beltBarGeo = useMemo(() => new THREE.BoxGeometry(2.6, 0.008, 0.08), []);

  // Streamlines & trailing wingtip vortices deflecting visibly with Front/Rear Wing setup
  const streamlines = useMemo(() => {
    const fwLift = (setup.frontWing / 15) * 0.26;
    const rwLift = (setup.rearWing / 15) * 0.38;
    const xs = [-0.75, -0.35, 0, 0.35, 0.75];

    const mainLines = xs.map((x, laneIdx) => {
      const isCenter = Math.abs(x) < 0.4;
      const pts: [number, number, number][] = [];
      for (let step = 0; step <= 28; step++) {
        const z = 4.8 - (step / 28) * 9.6;
        let y = isCenter ? 0.45 + (laneIdx % 2) * 0.22 : 0.28;
        let latOffset = 0;

        if (z < 3.1 && z > 1.8) {
          y += (0.28 + fwLift) * Math.exp(-((z - 2.4) ** 2) / 0.35);
          if (!isCenter) latOffset = Math.sign(x || 1) * 0.24;
        }
        if (z <= 1.8 && z >= -1.2) {
          if (isCenter) {
            y += 0.62 * Math.exp(-((z - 0.0) ** 2) / 0.8);
          } else {
            y += 0.26;
            latOffset = Math.sign(x) * 0.32;
          }
        }
        if (z < -1.4) {
          y += (0.48 + rwLift) * Math.exp(-((z + 2.3) ** 2) / 0.65);
        }

        pts.push([x + latOffset, y, z]);
      }
      return { pts, color: isCenter ? '#38bdf8' : '#facc15' };
    });

    // Twin Rear Wing Endplate Helical Vortices
    [-0.58, 0.58].forEach((vx) => {
      const vPts: [number, number, number][] = [];
      const radius = 0.06 + (setup.rearWing / 15) * 0.14;
      for (let step = 0; step <= 24; step++) {
        const z = -2.2 - (step / 24) * 3.0;
        const angle = step * 0.65 * Math.sign(vx);
        vPts.push([
          vx + Math.cos(angle) * radius,
          0.95 + Math.sin(angle) * radius + step * 0.01,
          z,
        ]);
      }
      mainLines.push({ pts: vPts, color: '#fb7185' });
    });

    return mainLines;
  }, [setup.frontWing, setup.rearWing]);

  // Animate airflow particles + rolling-road belt purely inside useFrame at 60 FPS
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const baseV = (windSpeedKmh / 240) * 10.5;

    // Rolling road calibration belt strips moving beneath the wheels
    if (beltRef.current) {
      beltOffsetRef.current = (beltOffsetRef.current + baseV * dt * 0.45) % 1.0;
      for (let b = 0; b < ROAD_BELT_COUNT; b++) {
        const zPos = 5.5 - b * 1.0 - beltOffsetRef.current;
        dummy.position.set(0, 0.012, zPos);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        beltRef.current.setMatrixAt(b, dummy.matrix);
      }
      beltRef.current.instanceMatrix.needsUpdate = true;
    }

    const mesh = instRef.current;
    if (!mesh) return;
    mesh.visible = showSmoke;
    if (!showSmoke) return;

    const rwDeflect = (setup.rearWing / 15) * 0.34;
    const fwDeflect = (setup.frontWing / 15) * 0.2;
    const t = state.clock.elapsedTime;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = seedsRef.current[i];
      const nearFrontWing = Math.exp(-((p.z - 2.55) ** 2) / 0.35);
      const nearCenterBody = Math.abs(p.x) < 0.7 && p.z < 1.6 && p.z > -1.4;
      const nearRearWing = Math.exp(-((p.z + 2.2) ** 2) / 0.4);
      const wakeZone = p.z < -2.3;

      const localSpeedMult =
        1.0 +
        nearFrontWing * (0.18 + fwDeflect * 0.5) +
        (nearCenterBody ? 0.22 : 0) +
        nearRearWing * (0.25 + rwDeflect * 0.45) -
        (wakeZone ? 0.28 : 0);

      p.z -= baseV * localSpeedMult * dt;
      if (p.z < -5.5) {
        p.z = 5.5;
      }

      let dy = 0;
      let dx = 0;
      if (p.z < 3.0 && p.z > 1.7 && p.y < 0.75) {
        dy += (0.2 + fwDeflect) * nearFrontWing;
      }
      if (p.z < 1.6 && p.z > -1.4 && Math.abs(p.x) < 0.85) {
        if (p.y > 0.35) {
          dy += 0.55 * Math.exp(-((p.z + 0.1) ** 2) / 0.75);
        } else {
          dx += Math.sign(p.x || 1) * 0.35;
        }
      }
      if (p.z < -1.4 && p.y < 1.3) {
        dy += (0.38 + rwDeflect) * Math.exp(-((p.z + 2.3) ** 2) / 0.7);
      }
      if (wakeZone) {
        dy += Math.sin(t * 9 + p.phase * 12 + p.z * 2) * (0.08 + rwDeflect * 0.25);
        dx += Math.cos(t * 7 + p.phase * 9) * 0.08;
      }

      dummy.position.set(p.x + dx, Math.max(0.06, p.y + dy), p.z);
      dummy.scale.set(1, 1, 0.75 + (windSpeedKmh / 340) * 1.15);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      velocityToColor(localSpeedMult * (0.65 + (windSpeedKmh / 340) * 0.55), tmpCol);
      mesh.setColorAt(i, tmpCol);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  const aero = computeAeroForces(setup, windSpeedKmh);
  const frontArrowLen = Math.min(2.1, Math.max(0.25, aero.frontDownforceN / 4200));
  const rearArrowLen = Math.min(2.4, Math.max(0.25, aero.rearDownforceN / 4200));
  const dragArrowLen = Math.min(2.4, Math.max(0.25, aero.dragN / 2200));

  return (
    <>
      <color attach="background" args={['#111827']} />
      <fog attach="fog" args={['#111827', 16, 38]} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[5, 8, 5]} intensity={1.65} />
      <directionalLight position={[-6, 3, -4]} intensity={0.75} color="#38bdf8" />

      {/* Illuminated Full-Scale CFD Chamber Walls & Rolling-Road Belt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[28, 28]} />
        <meshStandardMaterial color="#1b2434" roughness={0.42} metalness={0.35} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <planeGeometry args={[2.8, 12.5]} />
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[0, 1.55, 7.4]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.4, 0.16, 12, 32]} />
        <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 3.2, -7.2]}>
        <boxGeometry args={[12, 6.4, 0.4]} />
        <meshStandardMaterial color="#182232" roughness={0.6} />
      </mesh>
      <instancedMesh ref={beltRef} args={[beltBarGeo, undefined, ROAD_BELT_COUNT]}>
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} />
      </instancedMesh>
      {[-4.2, -1.4, 1.4, 4.2].map((rz) => (
        <mesh key={rz} position={[0, 1.55, rz]}>
          <torusGeometry args={[3.15, 0.055, 10, 48, Math.PI]} />
          <meshStandardMaterial color="#334155" emissive="#0ea5e9" emissiveIntensity={0.35} />
        </mesh>
      ))}

      {/* Downloaded Internet 3D F1 Chassis spinning on Rolling Road */}
      <RaceCar3D setup={setup} livery={livery} livePoseRef={tunnelPoseRef} />

      {/* Smoke Particle Flow (60 FPS InstancedMesh) */}
      <instancedMesh ref={instRef} args={[smokeStreamGeo, undefined, PARTICLE_COUNT]}>
        <meshBasicMaterial toneMapped={false} transparent opacity={0.85} />
      </instancedMesh>

      {/* Aerodynamic Streamlines & Wingtip Vortices */}
      {showStreamlines &&
        streamlines.map((line, i) => (
          <Line
            key={i}
            points={line.pts}
            color={line.color}
            lineWidth={1.6}
            transparent
            opacity={0.75}
          />
        ))}

      {/* Dynamic Aero Force Arrows (scale with v^2) */}
      {showForceArrows && (
        <group>
          <group position={[0, 0.9 + frontArrowLen * 0.5, 2.38]}>
            <mesh>
              <cylinderGeometry args={[0.045, 0.045, frontArrowLen, 12]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.6} />
            </mesh>
            <mesh position={[0, -frontArrowLen * 0.5 - 0.14, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.14, 0.28, 12]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.8} />
            </mesh>
          </group>

          <group position={[0, 1.45 + rearArrowLen * 0.5, -2.18]}>
            <mesh>
              <cylinderGeometry args={[0.05, 0.05, rearArrowLen, 12]} />
              <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.6} />
            </mesh>
            <mesh position={[0, -rearArrowLen * 0.5 - 0.14, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.15, 0.28, 12]} />
              <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.8} />
            </mesh>
          </group>

          <group position={[0, 0.85, -2.85 - dragArrowLen * 0.5]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.05, 0.05, dragArrowLen, 12]} />
              <meshStandardMaterial color="#e11d48" emissive="#e11d48" emissiveIntensity={0.65} />
            </mesh>
            <mesh position={[0, 0, -dragArrowLen * 0.5 - 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.15, 0.3, 12]} />
              <meshStandardMaterial color="#e11d48" emissive="#e11d48" emissiveIntensity={0.85} />
            </mesh>
          </group>
        </group>
      )}

      <OrbitControls
        enableDamping
        dampingFactor={0.07}
        minDistance={2.8}
        maxDistance={11}
        maxPolarAngle={Math.PI * 0.48}
        target={[0, 0.55, 0]}
      />
    </>
  );
};
