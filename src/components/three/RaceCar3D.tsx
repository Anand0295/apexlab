import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { CarPartId, CarSetup, LiveryId } from '../../sim/types';

export interface CarLivePose {
  speedMs: number;
  brakePct: number;
  pitchRad: number;
  rollRad: number;
  steerRad: number;
  drsActive: boolean;
  frontLockup: boolean;
}

interface RaceCar3DProps {
  setup: CarSetup;
  livery: LiveryId;
  interactive?: boolean;
  selectedPart?: CarPartId | null;
  onSelectPart?: (part: CarPartId) => void;
  livePoseRef?: React.MutableRefObject<CarLivePose>;
}

const MODEL_PATHS: Record<LiveryId, { url: string; yawFix: number; spinAxis: 'x' | 'z' }> = {
  redbull: { url: './models/chassis-navy.glb', yawFix: 0, spinAxis: 'x' },
  mercedes: { url: './models/chassis-silver.glb', yawFix: Math.PI / 2, spinAxis: 'z' },
  mclaren: { url: './models/chassis-mclaren.glb', yawFix: 0, spinAxis: 'x' },
  williams: { url: './models/chassis-williams.glb', yawFix: Math.PI / 2, spinAxis: 'z' },
};

// Preload downloaded internet F1 chassis GLBs
useGLTF.preload(MODEL_PATHS.redbull.url, false, true);
useGLTF.preload(MODEL_PATHS.mercedes.url, false, true);
useGLTF.preload(MODEL_PATHS.mclaren.url, false, true);
useGLTF.preload(MODEL_PATHS.williams.url, false, true);

const PART_HITBOXES: Record<
  CarPartId,
  { pos: [number, number, number]; size: [number, number, number]; extraPos?: [number, number, number][] }
> = {
  frontWing: { pos: [0, 0.22, 2.38], size: [2.05, 0.34, 0.72] },
  rearWing: { pos: [0, 0.88, -2.28], size: [1.28, 0.56, 0.66] },
  floor: { pos: [0, 0.14, -0.15], size: [1.85, 0.2, 3.35] },
  sidepods: {
    pos: [0.58, 0.44, -0.2],
    size: [0.56, 0.44, 1.95],
    extraPos: [[-0.58, 0.44, -0.2]],
  },
  suspension: {
    pos: [0.56, 0.42, 1.65],
    size: [0.58, 0.32, 0.62],
    extraPos: [
      [-0.56, 0.42, 1.65],
      [0.56, 0.42, -1.65],
      [-0.56, 0.42, -1.65],
    ],
  },
  brakes: {
    pos: [0.74, 0.37, 1.68],
    size: [0.32, 0.45, 0.45],
    extraPos: [
      [-0.74, 0.37, 1.68],
      [0.74, 0.37, -1.68],
      [-0.74, 0.37, -1.68],
    ],
  },
  tires: {
    pos: [0.88, 0.37, 1.68],
    size: [0.44, 0.76, 0.76],
    extraPos: [
      [-0.88, 0.37, 1.68],
      [0.88, 0.37, -1.68],
      [-0.88, 0.37, -1.68],
    ],
  },
};

const LoadedChassisMesh: React.FC<RaceCar3DProps> = ({
  setup,
  livery,
  interactive = false,
  selectedPart = null,
  onSelectPart,
  livePoseRef,
}) => {
  const { url, yawFix, spinAxis } = MODEL_PATHS[livery];
  const gltf = useGLTF(url, false, true);
  const [hoveredPart, setHoveredPart] = useState<CarPartId | null>(null);

  const rootGroupRef = useRef<THREE.Group>(null);
  const spinNodesRef = useRef<THREE.Object3D[]>([]);
  const drsNodeRef = useRef<THREE.Object3D | null>(null);
  const drsBaseRotRef = useRef<number>(0);
  const rainLightMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const discMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);

  const { normalizedScene, spinNodes, drsNode, drsBaseRot } = useMemo(() => {
    const wrapper = new THREE.Group();
    const clone = gltf.scene.clone(true);
    clone.rotation.y = yawFix;
    clone.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scale = 5.4 / Math.max(size.z, 0.5);
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

    const wheels: THREE.Object3D[] = [];
    let foundDrs: THREE.Object3D | null = null;
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      if (/^(FL_Tyre|FR_Tyre|RL_Tyre|RR_Tyre|Rim_|WHEEL_LF$|WHEEL_RF$|WHEEL_LR$|WHEEL_RR$|wheel_FL$|wheel_FR$|wheel_RL$|wheel_RR$)/i.test(obj.name)) {
        wheels.push(obj);
      }
      if (/^(WING_REAR_DRS|RearWing_Element_1)$/i.test(obj.name)) {
        foundDrs = obj;
      }
    });

    wrapper.add(clone);
    return {
      normalizedScene: wrapper,
      spinNodes: wheels,
      drsNode: foundDrs,
      drsBaseRot: foundDrs ? (foundDrs as THREE.Object3D).rotation.x : 0,
    };
  }, [gltf.scene, yawFix]);

  useEffect(() => {
    spinNodesRef.current = spinNodes;
    drsNodeRef.current = drsNode;
    drsBaseRotRef.current = drsBaseRot;
  }, [spinNodes, drsNode, drsBaseRot]);

  const wheelCoords: [number, number, number][] = [
    [0.88, 0.37, 1.66],
    [-0.88, 0.37, 1.66],
    [0.9, 0.38, -1.7],
    [-0.9, 0.38, -1.7],
  ];

  useFrame((_, delta) => {
    const pose = livePoseRef?.current;
    if (!pose) return;

    if (rootGroupRef.current) {
      rootGroupRef.current.rotation.x = pose.pitchRad;
      rootGroupRef.current.rotation.z = pose.rollRad;
      rootGroupRef.current.rotation.y = pose.steerRad * 0.08;
    }

    const spinStep = (pose.speedMs / 0.37) * Math.min(delta, 0.05) * (pose.frontLockup ? 0.15 : 1);
    const wheels = spinNodesRef.current;
    for (let i = 0; i < wheels.length; i++) {
      if (spinAxis === 'z') wheels[i].rotation.z += spinStep;
      else wheels[i].rotation.x += spinStep;
    }

    if (drsNodeRef.current) {
      const targetDrs = drsBaseRotRef.current + (pose.drsActive ? 0.36 : 0);
      drsNodeRef.current.rotation.x += (targetDrs - drsNodeRef.current.rotation.x) * 0.2;
    }

    if (rainLightMatRef.current) {
      rainLightMatRef.current.emissiveIntensity = pose.brakePct > 8 ? 3.8 : 0.45;
    }

    const discHeat = pose.brakePct > 5 ? 0.55 + (pose.brakePct / 100) * 2.8 : 0.08;
    discMatsRef.current.forEach((m) => {
      if (m) m.emissiveIntensity = discHeat;
    });
  });

  const bindPart = (part: CarPartId) =>
    interactive
      ? {
          onClick: (e: { stopPropagation: () => void }) => {
            e.stopPropagation();
            onSelectPart?.(part);
          },
          onPointerOver: (e: { stopPropagation: () => void }) => {
            e.stopPropagation();
            setHoveredPart(part);
            document.body.style.cursor = 'pointer';
          },
          onPointerOut: (e: { stopPropagation: () => void }) => {
            e.stopPropagation();
            setHoveredPart((prev) => (prev === part ? null : prev));
            document.body.style.cursor = 'auto';
          },
        }
      : {};

  return (
    <group ref={rootGroupRef}>
      <primitive object={normalizedScene} />
      <RealTyreSkin scene={normalizedScene} compound={setup.compound} livery={livery} />

      <mesh position={[0, 0.34, -2.56]}>
        <boxGeometry args={[0.08, 0.14, 0.04]} />
        <meshStandardMaterial
          ref={rainLightMatRef}
          color="#ef4444"
          emissive="#ef4444"
          emissiveIntensity={0.45}
        />
      </mesh>

      {wheelCoords.map(([wx, wy, wz], idx) => {
        const sign = wx > 0 ? 1 : -1;
        return (
          <group key={idx} position={[wx, wy, wz]}>
            <mesh position={[-sign * 0.14, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.175, 0.175, 0.04, 18]} />
              <meshStandardMaterial
                ref={(m) => {
                  if (m) discMatsRef.current[idx] = m;
                }}
                color="#7c2d12"
                emissive="#f97316"
                emissiveIntensity={0.12}
                transparent
                opacity={0.75}
              />
            </mesh>
          </group>
        );
      })}

      {interactive &&
        (Object.keys(PART_HITBOXES) as CarPartId[]).map((partId) => {
          const cfg = PART_HITBOXES[partId];
          const boxes = [cfg.pos, ...(cfg.extraPos || [])];
          const isSel = selectedPart === partId;
          const isHov = hoveredPart === partId;

          return boxes.map((pos, idx) => (
            <mesh key={`${partId}-${idx}`} position={pos} {...bindPart(partId)}>
              <boxGeometry args={cfg.size} />
              <meshBasicMaterial
                color={isSel ? '#e11d48' : '#38bdf8'}
                wireframe={isSel || isHov}
                transparent
                opacity={isSel ? 0.55 : isHov ? 0.35 : 0.0}
                depthWrite={false}
              />
            </mesh>
          ));
        })}
    </group>
  );
};

function getTyreRubberTone(compound: CarSetup['compound']): {
  sidewallHex: string;
  rubberHex: string;
  roughness: number;
  isWet: boolean;
} {
  switch (compound) {
    case 'Soft':
      return { sidewallHex: '#dc2626', rubberHex: '#18181b', roughness: 0.72, isWet: false };
    case 'Medium':
      return { sidewallHex: '#eab308', rubberHex: '#18181b', roughness: 0.76, isWet: false };
    case 'Hard':
      return { sidewallHex: '#f1f5f9', rubberHex: '#1c1917', roughness: 0.80, isWet: false };
    case 'Intermediate':
      return { sidewallHex: '#16a34a', rubberHex: '#171b22', roughness: 0.58, isWet: true };
    case 'Wet':
      return { sidewallHex: '#0284c7', rubberHex: '#141923', roughness: 0.50, isWet: true };
  }
}

const RealTyreSkin: React.FC<{
  scene: THREE.Object3D;
  compound: CarSetup['compound'];
  livery: LiveryId;
}> = ({ scene, compound, livery }) => {
  const rainBumpTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#181818';
      ctx.lineWidth = 5;
      for (let y = -128; y < 256; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(64, y + 28);
        ctx.lineTo(128, y);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
  }, []);

  useEffect(() => {
    const tone = getTyreRubberTone(compound);
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const nextMats = mats.map((orig) => {
        const mName = (orig.name || '').toLowerCase();
        const oName = (mesh.name || '').toLowerCase();
        const isSidewall =
          mName.includes('sidewall') ||
          mName === 'ext_tyre' ||
          mName === 'tyres';
        const isSlickRubber =
          mName.includes('slickrubber') ||
          isSidewall ||
          (oName.includes('tyre') && !mName.includes('rim') && !mName.includes('wheel_hub'));

        if (!isSidewall && !isSlickRubber) return orig;
        const m = (orig as THREE.MeshStandardMaterial).clone();
        if (mName.includes('sidewall') || mName === 'tyres' || mName === 'ext_tyre') {
          m.color.set(tone.sidewallHex).lerp(new THREE.Color(tone.rubberHex), 0.35);
          m.emissive.set('#000000');
          m.emissiveIntensity = 0;
        } else {
          m.color.set(tone.rubberHex);
        }
        m.roughness = tone.roughness;
        m.metalness = 0.05;
        m.bumpMap = tone.isWet ? rainBumpTex : null;
        m.bumpScale = tone.isWet ? 0.025 : 0;
        m.needsUpdate = true;
        return m;
      });
      mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
    });
  }, [scene, compound, livery, rainBumpTex]);

  return null;
};

export const RaceCar3D: React.FC<RaceCar3DProps> = (props) => {
  return (
    <Suspense
      fallback={
        <mesh position={[0, 0.45, 0]}>
          <boxGeometry args={[1.6, 0.65, 4.8]} />
          <meshStandardMaterial color="#1e293b" wireframe />
        </mesh>
      }
    >
      <LoadedChassisMesh {...props} />
    </Suspense>
  );
};
