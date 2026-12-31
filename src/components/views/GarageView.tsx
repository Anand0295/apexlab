import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import React, { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import type { CarPartId, CarSetup, LiveryId } from '../../sim/types';
import { CAR_PART_INFO } from '../three/carParts';
import { RaceCar3D } from '../three/RaceCar3D';

interface GarageViewProps {
  setup: CarSetup;
  livery: LiveryId;
  selectedPart: CarPartId;
  onSelectPart: (part: CarPartId) => void;
}

const PART_LIST: { id: CarPartId; label: string }[] = [
  { id: 'frontWing', label: 'Front Wing' },
  { id: 'rearWing', label: 'Rear Wing' },
  { id: 'floor', label: 'Floor' },
  { id: 'sidepods', label: 'Sidepods' },
  { id: 'suspension', label: 'Suspension' },
  { id: 'brakes', label: 'Brakes' },
  { id: 'tires', label: 'Tires' },
];

const GarageBayModel: React.FC = () => {
  const { scene } = useGLTF('./models/world/garage-bay.glb');
  const bay = useMemo(() => {
    const c = scene.clone(true);
    // Align satin mineral epoxy floor (~y = -0.085) cleanly at y = -0.02 and center around car
    c.scale.setScalar(0.58);
    c.position.set(1.5, 0.05, 0.8);
    c.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) m.receiveShadow = true;
    });
    return c;
  }, [scene]);
  return <primitive object={bay} />;
};

export const GarageView: React.FC<GarageViewProps> = ({
  setup,
  livery,
  selectedPart,
  onSelectPart,
}) => {
  const info = CAR_PART_INFO[selectedPart];

  return (
    <div className="center-viewport-stack">
      <div className="viewport-toolbar">
        <div>
          <span className="badge-dot" />
          <strong>GARAGE INSPECTION BAY</strong> · Click any 3D component or part tab below
        </div>
        <div className="part-pills" role="tablist" aria-label="Inspectable car parts">
          {PART_LIST.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip-btn ${selectedPart === p.id ? 'active' : ''}`}
              onClick={() => onSelectPart(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="canvas-box">
        <Canvas shadows camera={{ position: [4.2, 2.0, 4.4], fov: 40 }}>
          <color attach="background" args={['#141923']} />
          <fog attach="fog" args={['#141923', 18, 42]} />
          <ambientLight intensity={0.85} />
          <spotLight
            position={[6, 9, 6]}
            angle={0.45}
            penumbra={0.6}
            intensity={2.4}
            castShadow
          />
          <directionalLight position={[-6, 4, -5]} intensity={0.85} color="#38bdf8" />
          <Environment resolution={256}>
            <Lightformer form="rect" intensity={2.6} position={[0, 6, 2]} scale={[10, 4, 1]} rotation={[Math.PI / 2, 0, 0]} />
            <Lightformer form="rect" intensity={1.8} position={[-6, 3, 0]} scale={[8, 2, 1]} rotation={[0, Math.PI / 2, 0]} color="#93c5fd" />
            <Lightformer form="rect" intensity={1.6} position={[6, 3, 0]} scale={[8, 2, 1]} rotation={[0, -Math.PI / 2, 0]} color="#fca5a5" />
          </Environment>

          {/* Downloaded Real F1 Garage Bay GLB */}
          <Suspense fallback={null}>
            <GarageBayModel />
          </Suspense>

          <Suspense fallback={null}>
            <RaceCar3D
              setup={setup}
              livery={livery}
              interactive
              selectedPart={selectedPart}
              onSelectPart={onSelectPart}
            />
          </Suspense>

          <ContactShadows
            position={[0, 0.01, 0]}
            opacity={0.72}
            scale={10}
            blur={1.8}
            far={4}
          />
          <OrbitControls
            enableDamping
            dampingFactor={0.07}
            minDistance={2.8}
            maxDistance={9.5}
            maxPolarAngle={Math.PI * 0.48}
            target={[0, 0.45, 0]}
          />
        </Canvas>
      </div>

      <div className="part-inspector-card">
        <div className="part-inspector-head">
          <h4>{info.title}</h4>
          <span className="affected-tag">
            Controlled by: {info.sliders.join(' · ')}
          </span>
        </div>
        <p className="plain-desc">{info.role}</p>
        <p className="rule-note">
          <strong>Simulation Impact:</strong> {info.rule}
        </p>
      </div>
    </div>
  );
};
