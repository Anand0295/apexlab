import React, { useState } from "react";
import { ThreeEvent } from "@react-three/fiber";
import { COMPOUND_SPECS } from "../simulation/physics";
import { CarPartId, CarSetup } from "../types/apexlab";

interface RaceCar3DProps {
  setup: CarSetup;
  selectedPart?: CarPartId | null;
  onSelectPart?: (part: CarPartId) => void;
  interactive?: boolean;
}

export const RaceCar3D: React.FC<RaceCar3DProps> = ({
  setup,
  selectedPart,
  onSelectPart,
  interactive = false,
}) => {
  const [hovered, setHovered] = useState<CarPartId | null>(null);
  const tireColor = COMPOUND_SPECS[setup.tireCompound].color;
  const frontPitch = -(setup.frontWing / 25) * 0.28;
  const rearPitch = -(setup.rearWing / 30) * 0.34;

  const partProps = (part: CarPartId) =>
    interactive
      ? {
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            onSelectPart?.(part);
          },
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHovered(part);
            document.body.style.cursor = "pointer";
          },
          onPointerOut: () => {
            setHovered(null);
            document.body.style.cursor = "auto";
          },
        }
      : {};

  const emissiveFor = (part: CarPartId, base = "#000000") => {
    if (selectedPart === part) return "#e10600";
    if (hovered === part) return "#fb7185";
    return base;
  };

  const wheelPositions: [number, number, number][] = [
    [-0.92, 0.34, 1.55],
    [0.92, 0.34, 1.55],
    [-0.94, 0.36, -1.45],
    [0.94, 0.36, -1.45],
  ];

  return (
    <group>
      {/* Monocoque & Nose Cone */}
      <mesh position={[0, 0.48, 0.15]} castShadow>
        <boxGeometry args={[0.62, 0.42, 3.2]} />
        <meshStandardMaterial color="#181c24" metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.42, 1.95]} castShadow>
        <boxGeometry args={[0.42, 0.26, 0.9]} />
        <meshStandardMaterial color="#e10600" metalness={0.35} roughness={0.3} />
      </mesh>
      {/* Halo & Airbox */}
      <mesh position={[0, 0.82, -0.15]} castShadow>
        <boxGeometry args={[0.42, 0.28, 0.8]} />
        <meshStandardMaterial color="#e10600" metalness={0.4} roughness={0.3} />
      </mesh>

      {/* Venturi Floor */}
      <mesh position={[0, 0.18, -0.05]} castShadow {...partProps("floor")}>
        <boxGeometry args={[1.48, 0.06, 3.45]} />
        <meshStandardMaterial
          color="#11141a"
          metalness={0.5}
          roughness={0.5}
          emissive={emissiveFor("floor")}
          emissiveIntensity={0.45}
        />
      </mesh>

      {/* Sidepods */}
      {[-0.56, 0.56].map((x, idx) => (
        <mesh key={idx} position={[x, 0.44, -0.25]} castShadow {...partProps("sidepods")}>
          <boxGeometry args={[0.46, 0.36, 1.85]} />
          <meshStandardMaterial
            color="#222733"
            metalness={0.4}
            roughness={0.35}
            emissive={emissiveFor("sidepods")}
            emissiveIntensity={0.45}
          />
        </mesh>
      ))}

      {/* Front Wing */}
      <group position={[0, 0.22, 2.38]} rotation={[frontPitch, 0, 0]} {...partProps("frontWing")}>
        <mesh castShadow>
          <boxGeometry args={[1.92, 0.06, 0.44]} />
          <meshStandardMaterial
            color="#e10600"
            metalness={0.4}
            roughness={0.3}
            emissive={emissiveFor("frontWing")}
            emissiveIntensity={0.4}
          />
        </mesh>
        {[-0.95, 0.95].map((x, i) => (
          <mesh key={i} position={[x, 0.1, 0]}>
            <boxGeometry args={[0.04, 0.24, 0.46]} />
            <meshStandardMaterial color="#181c24" />
          </mesh>
        ))}
      </group>

      {/* Rear Wing */}
      <group position={[0, 0.96, -1.95]} {...partProps("rearWing")}>
        <mesh position={[0, -0.28, 0]}>
          <boxGeometry args={[0.08, 0.56, 0.22]} />
          <meshStandardMaterial color="#181c24" />
        </mesh>
        <mesh rotation={[rearPitch, 0, 0]} castShadow>
          <boxGeometry args={[1.38, 0.07, 0.38]} />
          <meshStandardMaterial
            color="#e10600"
            metalness={0.4}
            roughness={0.3}
            emissive={emissiveFor("rearWing")}
            emissiveIntensity={0.4}
          />
        </mesh>
        {[-0.68, 0.68].map((x, i) => (
          <mesh key={i} position={[x, -0.08, 0]}>
            <boxGeometry args={[0.04, 0.42, 0.42]} />
            <meshStandardMaterial color="#181c24" />
          </mesh>
        ))}
      </group>

      {/* Suspension Wishbones */}
      {wheelPositions.map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx * 0.56, wy + 0.04, wz]} {...partProps("suspension")}>
          <boxGeometry args={[0.62, 0.04, 0.07]} />
          <meshStandardMaterial
            color="#94a3b8"
            metalness={0.7}
            roughness={0.25}
            emissive={emissiveFor("suspension")}
            emissiveIntensity={0.5}
          />
        </mesh>
      ))}

      {/* Tires & Brakes */}
      {wheelPositions.map(([wx, wy, wz], idx) => (
        <group key={idx} position={[wx, wy, wz]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow {...partProps("tires")}>
            <cylinderGeometry args={[0.34, 0.34, 0.34, 24]} />
            <meshStandardMaterial
              color="#0f1116"
              roughness={0.85}
              emissive={emissiveFor("tires")}
              emissiveIntensity={0.35}
            />
          </mesh>
          {/* Compound Sidewall Ring */}
          <mesh rotation={[0, 0, Math.PI / 2]} position={[wx > 0 ? 0.175 : -0.175, 0, 0]}>
            <cylinderGeometry args={[0.24, 0.24, 0.02, 24]} />
            <meshStandardMaterial color={tireColor} />
          </mesh>
          {/* Brake Disc */}
          <mesh rotation={[0, 0, Math.PI / 2]} position={[wx > 0 ? -0.14 : 0.14, 0, 0]} {...partProps("brakes")}>
            <cylinderGeometry args={[0.2, 0.2, 0.05, 18]} />
            <meshStandardMaterial
              color="#f97316"
              metalness={0.6}
              roughness={0.3}
              emissive={emissiveFor("brakes", "#7c2d12")}
              emissiveIntensity={0.55}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};
