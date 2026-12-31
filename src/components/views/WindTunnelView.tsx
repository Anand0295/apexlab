import { Canvas } from '@react-three/fiber';
import React, { useState } from 'react';
import { computeAeroForces } from '../../sim/physicsModel';
import type { CarSetup, LiveryId, TunnelCameraMode } from '../../sim/types';
import { WindTunnel3D } from '../three/WindTunnel3D';

interface WindTunnelViewProps {
  setup: CarSetup;
  livery: LiveryId;
  windSpeedKmh: number;
  onWindSpeedChange: (spd: number) => void;
}

const CAM_MODES: { id: TunnelCameraMode; label: string }[] = [
  { id: 'quarter', label: '3/4 Tunnel' },
  { id: 'side', label: 'Side Profile' },
  { id: 'rear', label: 'Rear Diffuser' },
  { id: 'top', label: 'Top Plan' },
];

export const WindTunnelView: React.FC<WindTunnelViewProps> = ({
  setup,
  livery,
  windSpeedKmh,
  onWindSpeedChange,
}) => {
  const [showStreamlines, setShowStreamlines] = useState(true);
  const [showSmoke, setShowSmoke] = useState(true);
  const [showForceArrows, setShowForceArrows] = useState(true);
  const [cameraMode, setCameraMode] = useState<TunnelCameraMode>('quarter');

  const aero = computeAeroForces(setup, windSpeedKmh, livery);

  return (
    <div className="center-viewport-stack">
      <div className="viewport-toolbar">
        <div>
          <span className="badge-dot cyan" />
          <strong>CFD WIND TUNNEL · v² AERO SOLVER</strong>
        </div>

        <div className="toolbar-actions">
          <div className="wind-slider-inline">
            <label htmlFor="windSpeedInput">
              Airflow: <strong>{windSpeedKmh} km/h</strong>
            </label>
            <input
              id="windSpeedInput"
              type="range"
              min={60}
              max={340}
              step={10}
              value={windSpeedKmh}
              onChange={(e) => onWindSpeedChange(Number(e.target.value))}
            />
          </div>

          <button
            type="button"
            className={`chip-btn ${showStreamlines ? 'active' : ''}`}
            onClick={() => setShowStreamlines((v) => !v)}
          >
            Streamlines
          </button>
          <button
            type="button"
            className={`chip-btn ${showSmoke ? 'active' : ''}`}
            onClick={() => setShowSmoke((v) => !v)}
          >
            Smoke Flow
          </button>
          <button
            type="button"
            className={`chip-btn ${showForceArrows ? 'active' : ''}`}
            onClick={() => setShowForceArrows((v) => !v)}
          >
            Force Arrows
          </button>

          <div className="segmented" role="group" aria-label="Wind tunnel camera angle">
            {CAM_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`seg-btn ${cameraMode === m.id ? 'active' : ''}`}
                onClick={() => setCameraMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="canvas-box">
        <Canvas camera={{ position: [4.5, 2.1, 4.4], fov: 42 }}>
          <WindTunnel3D
            setup={setup}
            livery={livery}
            windSpeedKmh={windSpeedKmh}
            showStreamlines={showStreamlines}
            showSmoke={showSmoke}
            showForceArrows={showForceArrows}
            cameraMode={cameraMode}
          />
        </Canvas>

        <div className="aero-overlay-legend">
          <span><i className="dot blue" /> Slow / High Pressure</span>
          <span><i className="dot cyan" /> Fast Underbody / Flap</span>
          <span><i className="dot yellow" /> Peak Velocity</span>
          <span><i className="dot red" /> Rear Wake / Drag</span>
        </div>
      </div>

      <div className="aero-metrics-bar">
        <div className="aero-kpi">
          <span>Total Downforce (v²)</span>
          <strong>{Math.round(aero.downforceN).toLocaleString()} N</strong>
          <small>{Math.round(aero.downforceN / 9.81).toLocaleString()} kgf vertical load</small>
        </div>
        <div className="aero-kpi">
          <span>Aero Drag Force</span>
          <strong>{Math.round(aero.dragN).toLocaleString()} N</strong>
          <small>Cd·A = {aero.cdA.toFixed(3)} m²</small>
        </div>
        <div className="aero-kpi">
          <span>Aero Balance</span>
          <strong>{aero.aeroBalancePct.toFixed(1)}% Front</strong>
          <small>{(100 - aero.aeroBalancePct).toFixed(1)}% Rear</small>
        </div>
        <div className="aero-kpi">
          <span>Efficiency (L/D)</span>
          <strong>{aero.ldRatio.toFixed(2)} : 1</strong>
          <small>Cl·A = {aero.clA.toFixed(3)} m²</small>
        </div>
      </div>
    </div>
  );
};
