import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import React from 'react';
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
          <fog attach="fog" args={['#141923', 14, 34]} />
          <ambientLight intensity={0.7} />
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

          {/* F1 Team Pit Garage Floor, Telemetry Walls, Light Canopy & Slick Tyre Racks */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
            <planeGeometry args={[28, 28]} />
            <meshStandardMaterial color="#1e2636" roughness={0.28} metalness={0.25} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
            <ringGeometry args={[2.9, 3.08, 48]} />
            <meshBasicMaterial color="#e10600" transparent opacity={0.65} />
          </mesh>
          <mesh position={[0, 3.8, -5.8]}>
            <boxGeometry args={[18, 7.6, 0.35]} />
            <meshStandardMaterial color="#1b2230" roughness={0.65} />
          </mesh>
          <mesh position={[0, 3.6, -5.58]}>
            <boxGeometry args={[6.4, 2.2, 0.08]} />
            <meshStandardMaterial color="#0284c7" emissive="#0ea5e9" emissiveIntensity={0.45} />
          </mesh>
          <mesh position={[-5.8, 3.8, 0]}>
            <boxGeometry args={[0.35, 7.6, 18]} />
            <meshStandardMaterial color="#18202c" roughness={0.65} />
          </mesh>
          <mesh position={[0, 5.2, 0]}>
            <boxGeometry args={[5.5, 0.14, 7.5]} />
            <meshStandardMaterial color="#f8fafc" emissive="#e0f2fe" emissiveIntensity={1.1} />
          </mesh>
          {[-4.5, -3.9, -3.3].map((tz, i) => (
            <mesh key={i} position={[-4.9, 0.45, tz]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.36, 0.36, 0.38, 16]} />
              <meshStandardMaterial color="#0f172a" roughness={0.8} />
            </mesh>
          ))}

          <RaceCar3D
            setup={setup}
            livery={livery}
            interactive
            selectedPart={selectedPart}
            onSelectPart={onSelectPart}
          />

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
