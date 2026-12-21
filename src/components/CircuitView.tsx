import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  COMPOUND_SPECS,
  computeAero,
  computeTireGrip,
  getTrackCurvatureForCurve,
} from "../simulation/physics";
import { WORLD_CIRCUITS, buildCircuitCurve } from "../simulation/tracks";
import { CarSetup, TelemetrySnapshot } from "../types/apexlab";
import { RaceCar3D } from "./RaceCar3D";

interface CircuitViewProps {
  setup: CarSetup;
  onTelemetryTick: (snap: TelemetrySnapshot) => void;
}

type CameraMode = "chase" | "overhead" | "trackside";

const RainParticles: React.FC<{ wetness: number }> = ({ wetness }) => {
  const count = 420;
  const ptsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 110;
      arr[i * 3 + 1] = Math.random() * 28;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    return arr;
  }, []);

  useFrame((_, delta) => {
    if (!ptsRef.current || wetness < 20) return;
    const pos = ptsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const fallSpeed = (18 + wetness * 0.25) * delta;
    for (let i = 0; i < count; i++) {
      let y = pos.getY(i) - fallSpeed;
      if (y < 0.2) y = 28;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  });

  if (wetness < 20) return null;
  return (
    <points ref={ptsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#bae6fd" size={0.18} transparent opacity={Math.min(0.8, wetness / 110)} />
    </points>
  );
};

const TrackRibbon: React.FC<{ curve: THREE.CatmullRomCurve3; wetness: number; nightRace?: boolean }> = ({
  curve,
  wetness,
  nightRace,
}) => {
  const { roadGeo, kerbGeo } = useMemo(() => {
    const segs = 240;
    const width = 4.4;
    const kerbW = 5.1;
    const rPos: number[] = [];
    const kPos: number[] = [];
    const indices: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= segs; i++) {
      const u = (i % segs) / segs;
      const pt = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const sideR = new THREE.Vector3().crossVectors(tan, up).normalize().multiplyScalar(width / 2);
      const sideK = new THREE.Vector3().crossVectors(tan, up).normalize().multiplyScalar(kerbW / 2);
      rPos.push(pt.x - sideR.x, 0.04, pt.z - sideR.z, pt.x + sideR.x, 0.04, pt.z + sideR.z);
      kPos.push(pt.x - sideK.x, 0.02, pt.z - sideK.z, pt.x + sideK.x, 0.02, pt.z + sideK.z);
      if (i < segs) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(rPos, 3));
    rg.setIndex(indices);
    rg.computeVertexNormals();

    const kg = new THREE.BufferGeometry();
    kg.setAttribute("position", new THREE.Float32BufferAttribute(kPos, 3));
    kg.setIndex(indices);
    kg.computeVertexNormals();
    return { roadGeo: rg, kerbGeo: kg };
  }, [curve]);

  const startPt = curve.getPointAt(0);
  const asphaltColor = wetness > 30 ? "#131922" : "#222630";

  return (
    <group>
      <mesh geometry={kerbGeo} receiveShadow>
        <meshStandardMaterial color="#e10600" roughness={0.85} />
      </mesh>
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          color={asphaltColor}
          roughness={wetness > 30 ? 0.18 : 0.78}
          metalness={wetness > 30 ? 0.45 : 0.08}
        />
      </mesh>
      {/* Start/Finish Gantry */}
      <mesh position={[startPt.x, 2.0, startPt.z]}>
        <boxGeometry args={[0.45, 4.0, 5.6]} />
        <meshStandardMaterial color="#e10600" emissive={nightRace ? "#991b1b" : "#000000"} wireframe />
      </mesh>
    </group>
  );
};

const DrivingLoop: React.FC<{
  setup: CarSetup;
  curve: THREE.CatmullRomCurve3;
  lengthKm: number;
  paused: boolean;
  speedMult: number;
  camMode: CameraMode;
  resetSignal: number;
  onTelemetryTick: (snap: TelemetrySnapshot) => void;
}> = ({ setup, curve, lengthKm, paused, speedMult, camMode, resetSignal, onTelemetryTick }) => {
  const carRef = useRef<THREE.Group>(null);
  const simRef = useRef({
    u: 0,
    speedKmh: 185,
    tireTempC: 86,
    tireWearPct: 0,
    fuelKg: 55,
    lap: 1,
    lapStartSec: 0,
    lastLapTime: 0,
    s1: 0,
    s2: 0,
    s3: 0,
    lastChartPush: 0,
    lastReset: resetSignal,
    lastCircuit: setup.circuitId,
  });

  useFrame((state, delta) => {
    const sim = simRef.current;
    if (sim.lastReset !== resetSignal || sim.lastCircuit !== setup.circuitId) {
      sim.u = 0;
      sim.speedKmh = 160;
      sim.tireTempC = 84;
      sim.tireWearPct = 0;
      sim.fuelKg = 55;
      sim.lap = 1;
      sim.lapStartSec = state.clock.elapsedTime;
      sim.lastReset = resetSignal;
      sim.lastCircuit = setup.circuitId;
    }

    const dt = Math.min(0.05, delta) * (paused ? 0 : speedMult);
    const curv = getTrackCurvatureForCurve(curve, sim.u);
    const grip = computeTireGrip(setup, sim.tireTempC, sim.tireWearPct);
    const aero = computeAero(setup, sim.speedKmh);

    const topSpeed = Math.max(210, 338 - setup.rearWing * 1.25 - setup.frontWing * 0.55 - sim.fuelKg * 0.06);
    const cornerCap = Math.min(topSpeed, Math.max(76, (108 + aero.totalCl * 9.5) * grip / (1 + curv * 7.2)));
    const targetSpeed = curv > 0.14 ? cornerCap : topSpeed;

    const accelRate = sim.speedKmh < targetSpeed ? 56 * grip : -98 * (1 + setup.brakeBalance * 0.005);
    const prevSpeed = sim.speedKmh;
    sim.speedKmh = Math.max(62, Math.min(topSpeed, sim.speedKmh + accelRate * dt));
    const accelG = (sim.speedKmh - prevSpeed) / Math.max(0.001, dt * 35.3);

    const trackLengthM = lengthKm * 540;
    const prevU = sim.u;
    sim.u = (sim.u + ((sim.speedKmh / 3.6) * dt) / trackLengthM) % 1;

    const elapsedLap = (state.clock.elapsedTime - sim.lapStartSec) * speedMult;
    if (prevU < 0.33 && sim.u >= 0.33) sim.s1 = Number((elapsedLap * 0.33).toFixed(2));
    if (prevU < 0.66 && sim.u >= 0.66) sim.s2 = Number((elapsedLap * 0.34).toFixed(2));
    if (sim.u < prevU) {
      sim.s3 = Number((elapsedLap * 0.33).toFixed(2));
      sim.lastLapTime = Number((sim.s1 + sim.s2 + sim.s3 || 81.4).toFixed(3));
      sim.lap += 1;
      sim.lapStartSec = state.clock.elapsedTime;
    }

    const spec = COMPOUND_SPECS[setup.tireCompound];
    sim.tireWearPct = Math.min(100, sim.tireWearPct + (spec.wearPerLap / 80) * dt * 4);
    sim.fuelKg = Math.max(2, sim.fuelKg - 0.03 * dt);
    const heatGain = (curv * 40 + (sim.speedKmh / 320) * 6 - setup.trackWetness * 0.14) * dt;
    sim.tireTempC = Math.max(45, Math.min(125, sim.tireTempC + heatGain + (88 - sim.tireTempC) * 0.15 * dt));

    const pt = curve.getPointAt(sim.u);
    const tan = curve.getTangentAt(sim.u).normalize();
    if (carRef.current) {
      carRef.current.position.set(pt.x, 0.07, pt.z);
      carRef.current.lookAt(pt.x + tan.x, 0.07, pt.z + tan.z);
    }

    if (camMode === "chase") {
      const camTarget = pt.clone().sub(tan.clone().multiplyScalar(8.5)).add(new THREE.Vector3(0, 3.6, 0));
      state.camera.position.lerp(camTarget, 0.12);
      state.camera.lookAt(pt.x + tan.x * 4, 0.6, pt.z + tan.z * 4);
    } else if (camMode === "overhead") {
      state.camera.position.lerp(new THREE.Vector3(pt.x, 42, pt.z + 12), 0.1);
      state.camera.lookAt(pt.x, 0, pt.z);
    } else {
      state.camera.position.lerp(new THREE.Vector3(0, 16, 48), 0.08);
      state.camera.lookAt(pt.x, 0.5, pt.z);
    }

    if (state.clock.elapsedTime - sim.lastChartPush >= 0.1) {
      sim.lastChartPush = state.clock.elapsedTime;
      const throttle = accelRate > 0 ? Math.min(100, Math.round((targetSpeed - sim.speedKmh) * 2.5 + 45)) : 0;
      const brake = accelRate < 0 ? Math.min(100, Math.round((sim.speedKmh - targetSpeed) * 2.2 + 25)) : 0;
      const gear = Math.min(8, Math.max(1, Math.floor(sim.speedKmh / 41) + 1));
      const rpm = Math.round(7800 + ((sim.speedKmh % 41) / 41) * 4900);

      onTelemetryTick({
        speedKmh: Math.round(sim.speedKmh),
        rpm,
        gear,
        throttle,
        brake,
        accelG: Number(accelG.toFixed(2)),
        tireTempC: Number(sim.tireTempC.toFixed(1)),
        tireWearPct: Number(sim.tireWearPct.toFixed(1)),
        fuelKg: Number(sim.fuelKg.toFixed(1)),
        lap: sim.lap,
        sector1: sim.s1,
        sector2: sim.s2,
        sector3: sim.s3,
        currentLapTime: Number(elapsedLap.toFixed(2)),
        lastLapTime: sim.lastLapTime,
        downforceN: Math.round(aero.downforceN),
        dragN: Math.round(aero.dragN),
        aeroBalancePct: Number(aero.aeroBalancePct.toFixed(1)),
        frontLockRisk: setup.brakeBalance > 62 && brake > 40,
      });
    }
  });

  return (
    <group ref={carRef}>
      <RaceCar3D setup={setup} />
    </group>
  );
};

export const CircuitView: React.FC<CircuitViewProps> = ({ setup, onTelemetryTick }) => {
  const [paused, setPaused] = useState(false);
  const [speedMult, setSpeedMult] = useState(1);
  const [camMode, setCamMode] = useState<CameraMode>("chase");
  const [resetSignal, setResetSignal] = useState(0);

  const circuit = WORLD_CIRCUITS.find((c) => c.id === setup.circuitId) ?? WORLD_CIRCUITS[0];
  const curve = useMemo(() => buildCircuitCurve(circuit.id), [circuit.id]);

  const skyColor = circuit.nightRace
    ? "#05070e"
    : setup.trackWetness > 50
    ? "#1e293b"
    : setup.trackWetness > 15
    ? "#334155"
    : "#162032";

  return (
    <div className="relative w-full h-full flex flex-col">
      <div className="flex-1 relative min-h-[340px] rounded-xl overflow-hidden border border-zinc-800 bg-[#0b0d12]">
        <Canvas shadows gl={{ toneMapping: THREE.ACESFilmicToneMapping }} camera={{ position: [0, 18, 44], fov: 46 }}>
          <color attach="background" args={[skyColor]} />
          <fog attach="fog" args={[skyColor, 45, 165]} />
          <ambientLight intensity={circuit.nightRace ? 0.55 : 0.75} />
          <directionalLight position={[30, 45, 25]} intensity={circuit.nightRace ? 1.2 : 1.9} castShadow />
          {circuit.nightRace && (
            <>
              <pointLight position={[-30, 14, 15]} intensity={2.2} distance={80} color="#e0f2fe" />
              <pointLight position={[30, 14, -15]} intensity={2.2} distance={80} color="#e0f2fe" />
            </>
          )}
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[260, 260]} />
            <meshStandardMaterial color={circuit.nightRace ? "#0b0f17" : "#111a14"} roughness={0.95} />
          </mesh>
          <TrackRibbon curve={curve} wetness={setup.trackWetness} nightRace={circuit.nightRace} />
          <RainParticles wetness={setup.trackWetness} />
          <DrivingLoop
            setup={setup}
            curve={curve}
            lengthKm={circuit.lengthKm}
            paused={paused}
            speedMult={speedMult}
            camMode={camMode}
            resetSignal={resetSignal}
            onTelemetryTick={onTelemetryTick}
          />
          <OrbitControls enablePan={false} />
        </Canvas>

        {/* Circuit Controls Bar */}
        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button onClick={() => setPaused((p) => !p)} className="px-3 py-1 rounded-md text-xs font-semibold bg-[#e10600] text-white">
              {paused ? "Resume" : "Pause"}
            </button>
            <button onClick={() => setResetSignal((r) => r + 1)} className="px-3 py-1 rounded-md text-xs font-medium bg-zinc-900/90 text-zinc-200 border border-zinc-700">
              Restart
            </button>
            {[1, 2, 4].map((m) => (
              <button
                key={m}
                onClick={() => setSpeedMult(m)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium ${speedMult === m ? "bg-zinc-100 text-zinc-900" : "bg-zinc-900/90 text-zinc-300 border border-zinc-700"}`}
              >
                {m}x
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            {(["chase", "overhead", "trackside"] as CameraMode[]).map((cm) => (
              <button
                key={cm}
                onClick={() => setCamMode(cm)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize ${camMode === cm ? "bg-[#e10600] text-white" : "bg-zinc-900/90 text-zinc-300 border border-zinc-700"}`}
              >
                {cm}
              </button>
            ))}
          </div>
        </div>

        {/* Circuit Info Pill */}
        <div className="absolute bottom-3 left-3 bg-zinc-950/85 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200">
          <b>{circuit.name}</b> ({circuit.country}) &nbsp;|&nbsp; {circuit.lengthKm} km &nbsp;|&nbsp;
          {circuit.nightRace ? " Night Session" : " Daylight"} &nbsp;|&nbsp;
          {setup.trackWetness >= 60 ? " Heavy Storm" : setup.trackWetness >= 20 ? " Rain" : " Dry"}
        </div>
      </div>
    </div>
  );
};
