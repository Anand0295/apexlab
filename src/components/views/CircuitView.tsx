import { Canvas } from '@react-three/fiber';
import { Flag, Pause, Play, RotateCcw } from 'lucide-react';
import React from 'react';
import type {
  CarSetup,
  CircuitCameraMode,
  LiveryId,
  LivePhysicsState,
} from '../../sim/types';
import { CircuitTrack3D } from '../three/CircuitTrack3D';

interface CircuitViewProps {
  setup: CarSetup;
  livery: LiveryId;
  cameraMode: CircuitCameraMode;
  onCameraChange: (mode: CircuitCameraMode) => void;
  paused: boolean;
  onTogglePause: () => void;
  onRestart: () => void;
  simSpeed: 1 | 2 | 4;
  onSpeedChange: (speed: 1 | 2 | 4) => void;
  physicsRef: React.MutableRefObject<LivePhysicsState>;
}

const CAMERA_OPTIONS: { id: CircuitCameraMode; label: string }[] = [
  { id: 'chase', label: 'Chase Cam' },
  { id: 'onboard', label: 'T-Cam Onboard' },
  { id: 'heli', label: 'Helicopter' },
  { id: 'trackside', label: 'Trackside TV' },
];

export const CircuitView: React.FC<CircuitViewProps> = ({
  setup,
  livery,
  cameraMode,
  onCameraChange,
  paused,
  onTogglePause,
  onRestart,
  simSpeed,
  onSpeedChange,
  physicsRef,
}) => {
  return (
    <div className="center-viewport-stack">
      <div className="viewport-toolbar">
        <div>
          <span className="badge-dot green" />
          <strong>APEXLAB CIRCUIT (5.24 KM SIMULATED)</strong>
        </div>

        <div className="toolbar-actions">
          <div className="segmented" role="group" aria-label="Camera angle">
            {CAMERA_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`seg-btn ${cameraMode === c.id ? 'active' : ''}`}
                onClick={() => onCameraChange(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="segmented" role="group" aria-label="Simulation speed">
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                className={`seg-btn ${simSpeed === spd ? 'active' : ''}`}
                onClick={() => onSpeedChange(spd)}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            className="action-btn"
            style={{ borderColor: '#f59e0b', color: '#fbbf24' }}
            onClick={() => {
              physicsRef.current.pitRequested = true;
            }}
            title="Schedule a live Pit Stop with animated pit crew at the next main straight"
          >
            <Flag size={14} />
            Box This Lap
          </button>
          <button type="button" className="action-btn" onClick={onTogglePause}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" className="action-btn" onClick={onRestart}>
            <RotateCcw size={14} />
            Restart
          </button>
        </div>
      </div>

      <div className="canvas-box">
        <Canvas shadows camera={{ position: [0, 12, -22], fov: 50 }}>
          <CircuitTrack3D
            setup={setup}
            livery={livery}
            cameraMode={cameraMode}
            paused={paused}
            simSpeed={simSpeed}
            physicsRef={physicsRef}
          />
        </Canvas>
      </div>
    </div>
  );
};
