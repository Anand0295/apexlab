import React, { useState } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, Grid, OrbitControls } from "@react-three/drei";
import { PART_EXPLANATIONS } from "../simulation/physics";
import { CarPartId, CarSetup } from "../types/apexlab";
import { RaceCar3D } from "./RaceCar3D";

interface GarageViewProps {
  setup: CarSetup;
}

export const GarageView: React.FC<GarageViewProps> = ({ setup }) => {
  const [selectedPart, setSelectedPart] = useState<CarPartId>("frontWing");
  const info = PART_EXPLANATIONS[selectedPart];

  return (
    <div className="relative w-full h-full flex flex-col">
      <div className="flex-1 relative min-h-[340px] rounded-xl overflow-hidden border border-zinc-800 bg-[#0b0d12]">
        <Canvas shadows camera={{ position: [3.6, 2.0, 4.2], fov: 42 }}>
          <color attach="background" args={["#0b0d12"]} />
          <ambientLight intensity={0.65} />
          <directionalLight position={[5, 8, 5]} intensity={1.8} castShadow />
          <pointLight position={[-4, 3, -3]} intensity={0.7} color="#e10600" />
          <RaceCar3D setup={setup} selectedPart={selectedPart} onSelectPart={setSelectedPart} interactive />
          <ContactShadows position={[0, 0.01, 0]} opacity={0.65} scale={10} blur={2} />
          <Grid infiniteGrid fadeDistance={18} cellColor="#1f2430" sectionColor="#2c3344" />
          <OrbitControls enablePan={false} minDistance={2.4} maxDistance={8.5} maxPolarAngle={Math.PI / 2 - 0.05} />
        </Canvas>

        {/* Part selector quick pills */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 max-w-[75%]">
          {(Object.keys(PART_EXPLANATIONS) as CarPartId[]).map((pid) => (
            <button
              key={pid}
              onClick={() => setSelectedPart(pid)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                selectedPart === pid
                  ? "bg-[#e10600] text-white"
                  : "bg-zinc-900/85 text-zinc-300 border border-zinc-700 hover:border-zinc-500"
              }`}
            >
              {PART_EXPLANATIONS[pid].title.split(" ")[0]}
            </button>
          ))}
        </div>

        {/* Selected Part Explanation Card */}
        <div className="absolute bottom-3 left-3 right-3 bg-zinc-950/90 backdrop-blur border border-zinc-800 rounded-lg p-3">
          <div className="text-xs uppercase tracking-wider text-[#e10600] font-semibold">
            Selected Component — {info.title}
          </div>
          <p className="text-xs text-zinc-200 mt-1">{info.summary}</p>
          <p className="text-xs text-zinc-400 mt-1">
            <span className="text-zinc-200 font-medium">Setup Impact:</span> {info.effect}
          </p>
        </div>
      </div>
    </div>
  );
};
