import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Grid, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { computeAero } from "../simulation/physics";
import { CarSetup } from "../types/apexlab";
import { RaceCar3D } from "./RaceCar3D";

interface WindTunnelViewProps {
  setup: CarSetup;
}

const AirflowParticles: React.FC<{ windSpeed: number; mode: "streamline" | "smoke"; rearWing: number }> = ({
  windSpeed,
  mode,
  rearWing,
}) => {
  const count = 320;
  const ptsRef = useRef<THREE.Points>(null);

  const { positions, colors } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 2.6;
      pos[i * 3 + 1] = 0.2 + Math.random() * 1.4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 9;
      col[i * 3] = 0.2;
      col[i * 3 + 1] = 0.85;
      col[i * 3 + 2] = 1.0;
    }
    return { positions: pos, colors: col };
  }, []);

  useFrame((_, delta) => {
    if (!ptsRef.current) return;
    const posAttr = ptsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const colAttr = ptsRef.current.geometry.attributes.color as THREE.BufferAttribute;
    const speedFactor = (windSpeed / 120) * delta * 6.5;

    for (let i = 0; i < count; i++) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i) - speedFactor;

      // Deflect upward over nose & rear wing wake
      if (z < 2.2 && z > -2.4 && Math.abs(x) < 1.1) {
        y += (0.015 + rearWing * 0.0008) * speedFactor;
        if (mode === "smoke") x += (Math.random() - 0.5) * 0.03;
      }

      if (z < -4.5) {
        z = 4.5;
        y = 0.2 + Math.random() * 1.4;
        x = (Math.random() - 0.5) * 2.6;
      }

      posAttr.setXYZ(i, x, y, z);
      const heat = Math.min(1, windSpeed / 320);
      colAttr.setXYZ(i, heat, 0.75 - heat * 0.45, 1.0 - heat * 0.7);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  });

  return (
    <points ref={ptsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-color" count={count} array={colors} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial size={mode === "smoke" ? 0.11 : 0.065} vertexColors transparent opacity={mode === "smoke" ? 0.55 : 0.88} />
    </points>
  );
};

export const WindTunnelView: React.FC<WindTunnelViewProps> = ({ setup }) => {
  const [windSpeed, setWindSpeed] = useState(240);
  const [flowMode, setFlowMode] = useState<"streamline" | "smoke">("streamline");
  const [showArrows, setShowArrows] = useState(true);
  const [camPreset, setCamPreset] = useState<[number, number, number]>([4.2, 1.6, 2.2]);

  const aero = computeAero(setup, windSpeed);
  const downScale = Math.min(2.2, 0.5 + aero.downforceN / 9000);
  const dragScale = Math.min(2.2, 0.4 + aero.dragN / 3500);

  return (
    <div className="relative w-full h-full flex flex-col">
      <div className="flex-1 relative min-h-[340px] rounded-xl overflow-hidden border border-zinc-800 bg-[#0b0d12]">
        <Canvas shadows camera={{ position: camPreset, fov: 44 }}>
          <color attach="background" args={["#0b0d12"]} />
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 8, 5]} intensity={1.5} />
          <RaceCar3D setup={setup} />
          <AirflowParticles windSpeed={windSpeed} mode={flowMode} rearWing={setup.rearWing} />
          {showArrows && (
            <group>
              {/* Downforce arrow */}
              <mesh position={[0, 1.6 + downScale * 0.4, 0]}>
                <cylinderGeometry args={[0.05, 0.05, downScale, 12]} />
                <meshStandardMaterial color="#10b981" emissive="#059669" />
              </mesh>
              {/* Drag arrow */}
              <mesh position={[0, 0.85, -2.5 - dragScale * 0.4]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.05, 0.05, dragScale, 12]} />
                <meshStandardMaterial color="#e10600" emissive="#991b1b" />
              </mesh>
            </group>
          )}
          <Grid infiniteGrid fadeDistance={16} cellColor="#1f2430" sectionColor="#2c3344" />
          <OrbitControls target={[0, 0.6, 0]} />
        </Canvas>

        {/* Controls Overlay */}
        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 bg-zinc-950/85 border border-zinc-800 rounded-lg px-3 py-1.5">
            <span className="text-xs text-zinc-300">Wind: {windSpeed} km/h</span>
            <input
              type="range"
              min={60}
              max={340}
              value={windSpeed}
              onChange={(e) => setWindSpeed(Number(e.target.value))}
              className="w-28 accent-[#e10600]"
            />
            <button
              onClick={() => setFlowMode((m) => (m === "streamline" ? "smoke" : "streamline"))}
              className="px-2 py-0.5 rounded text-xs bg-zinc-800 text-zinc-200"
            >
              {flowMode === "streamline" ? "Streamlines" : "Smoke"}
            </button>
            <button
              onClick={() => setShowArrows((s) => !s)}
              className={`px-2 py-0.5 rounded text-xs ${showArrows ? "bg-[#e10600] text-white" : "bg-zinc-800 text-zinc-300"}`}
            >
              Force Arrows
            </button>
          </div>

          <div className="flex gap-1.5">
            {[
              { label: "Side Aero", pos: [4.8, 1.3, 0.2] as [number, number, number] },
              { label: "Front Nose", pos: [0.2, 1.4, 5.2] as [number, number, number] },
              { label: "Top Wake", pos: [0.1, 6.2, 0.5] as [number, number, number] },
            ].map((c) => (
              <button
                key={c.label}
                onClick={() => setCamPreset(c.pos)}
                className="px-2.5 py-1 rounded text-xs bg-zinc-900/90 text-zinc-200 border border-zinc-700"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Aero Readout */}
        <div className="absolute bottom-3 left-3 right-3 grid grid-cols-3 gap-2">
          <div className="bg-zinc-950/90 border border-zinc-800 rounded-lg p-2.5 text-center">
            <div className="text-[11px] text-zinc-400 uppercase">Downforce</div>
            <div className="text-base font-bold text-emerald-400">{Math.round(aero.downforceN).toLocaleString()} N</div>
          </div>
          <div className="bg-zinc-950/90 border border-zinc-800 rounded-lg p-2.5 text-center">
            <div className="text-[11px] text-zinc-400 uppercase">Drag</div>
            <div className="text-base font-bold text-[#e10600]">{Math.round(aero.dragN).toLocaleString()} N</div>
          </div>
          <div className="bg-zinc-950/90 border border-zinc-800 rounded-lg p-2.5 text-center">
            <div className="text-[11px] text-zinc-400 uppercase">Aero Balance</div>
            <div className="text-base font-bold text-sky-400">{aero.aeroBalancePct.toFixed(1)}% Front</div>
          </div>
        </div>
      </div>
    </div>
  );
};
