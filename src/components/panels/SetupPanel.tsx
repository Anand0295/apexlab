import { Bookmark, RotateCcw, Sliders } from 'lucide-react';
import React, { useState } from 'react';
import {
  BASELINE_SETUP,
  COMPOUND_SPECS,
  formatLapTime,
  predictSetupLapTime,
  TEAM_SPECS,
} from '../../sim/physicsModel';
import type { CarSetup, LiveryId, TireCompound } from '../../sim/types';

interface SetupPanelProps {
  setup: CarSetup;
  onChange: (next: CarSetup) => void;
  livery: LiveryId;
  onLiveryChange: (livery: LiveryId) => void;
}

const COMPOUNDS: TireCompound[] = ['Soft', 'Medium', 'Hard', 'Intermediate', 'Wet'];

export const SetupPanel: React.FC<SetupPanelProps> = ({
  setup,
  onChange,
  livery,
  onLiveryChange,
}) => {
  const [pinnedSetup, setPinnedSetup] = useState<CarSetup | null>(null);
  const teamSpec = TEAM_SPECS[livery];
  const prediction = React.useMemo(() => predictSetupLapTime(setup, undefined, undefined, 8, false, livery), [setup, livery]);
  const pinnedPred = React.useMemo(
    () => (pinnedSetup ? predictSetupLapTime(pinnedSetup, undefined, undefined, 8, false, livery) : null),
    [pinnedSetup, livery]
  );

  const delta = pinnedPred
    ? prediction.lapTimeS - pinnedPred.lapTimeS
    : prediction.baselineDeltaS;
  const deltaLabel = pinnedPred ? 'Pinned Ref' : 'Baseline';
  const deltaStr =
    Math.abs(delta) < 0.002
      ? `0.000 s (${deltaLabel})`
      : `${delta > 0 ? '+' : ''}${delta.toFixed(3)} s`;

  const setField = <K extends keyof CarSetup>(key: K, value: CarSetup[K]) => {
    onChange({ ...setup, [key]: value });
  };

  return (
    <aside className="side-panel setup-panel" aria-label="Car Setup">
      <div className="panel-head">
        <div className="panel-title-row">
          <Sliders size={15} className="accent-icon" />
          <h2>CAR SETUP</h2>
        </div>
        <div style={{ display: 'flex', gap: '0.3rem' }}>
          <button
            type="button"
            className="reset-btn"
            style={pinnedSetup ? { borderColor: '#38bdf8', color: '#38bdf8' } : undefined}
            onClick={() => setPinnedSetup((prev) => (prev ? null : { ...setup }))}
            title={pinnedSetup ? 'Clear pinned reference setup' : 'Pin current setup for A/B comparison'}
          >
            <Bookmark size={12} />
            {pinnedSetup ? 'Clear Ref' : 'Pin Ref'}
          </button>
          <button
            type="button"
            className="reset-btn"
            onClick={() => onChange({ ...BASELINE_SETUP })}
            title="Reset to baseline setup"
          >
            <RotateCcw size={13} />
            Reset
          </button>
        </div>
      </div>

      <div className="prediction-card">
        <div className="pred-top">
          <span className="pred-lbl">PREDICTED LAP</span>
          <span className={`delta-chip ${delta < -0.01 ? 'good' : delta > 0.01 ? 'bad' : 'neutral'}`}>
            {deltaStr}
          </span>
        </div>
        <div className="pred-time">{formatLapTime(prediction.lapTimeS)}</div>
        <div className="pred-sub">
          Vmax {Math.round(prediction.vmaxKmh)} km/h · Aero Bal {prediction.aeroBalancePct.toFixed(1)}% F
        </div>
        {pinnedPred && (
          <div className="pred-sub" style={{ color: '#38bdf8' }}>
            vs Ref: {formatLapTime(pinnedPred.lapTimeS)} ({Math.round(pinnedPred.vmaxKmh)} km/h)
          </div>
        )}
        {prediction.lockupRisk && (
          <div className="lockup-warn">Front Brake Lockup Risk (&gt;59.5%)</div>
        )}
      </div>

      <div className="sliders-stack">
        <div className="slider-group">
          <div className="slider-lbl">
            <label htmlFor="frontWingRange">Front Wing Angle</label>
            <strong>{setup.frontWing}°</strong>
          </div>
          <input
            id="frontWingRange"
            type="range"
            min={0}
            max={15}
            step={1}
            value={setup.frontWing}
            onChange={(e) => setField('frontWing', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <div className="slider-lbl">
            <label htmlFor="rearWingRange">Rear Wing Angle</label>
            <strong>{setup.rearWing}°</strong>
          </div>
          <input
            id="rearWingRange"
            type="range"
            min={0}
            max={15}
            step={1}
            value={setup.rearWing}
            onChange={(e) => setField('rearWing', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <div className="slider-lbl">
            <label htmlFor="suspRange">Suspension Stiffness</label>
            <strong>{setup.suspensionStiffness}/10</strong>
          </div>
          <input
            id="suspRange"
            type="range"
            min={1}
            max={10}
            step={1}
            value={setup.suspensionStiffness}
            onChange={(e) => setField('suspensionStiffness', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <div className="slider-lbl">
            <label htmlFor="brakeBalRange">Brake Balance (Front)</label>
            <strong style={{ color: setup.brakeBalance > 59.5 ? '#ef4444' : undefined }}>
              {setup.brakeBalance}%
            </strong>
          </div>
          <input
            id="brakeBalRange"
            type="range"
            min={50}
            max={65}
            step={0.5}
            value={setup.brakeBalance}
            onChange={(e) => setField('brakeBalance', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <div className="slider-lbl">
            <label htmlFor="pressureRange">Tire Pressure</label>
            <strong>{setup.tirePressure.toFixed(1)} psi</strong>
          </div>
          <input
            id="pressureRange"
            type="range"
            min={19}
            max={25}
            step={0.5}
            value={setup.tirePressure}
            onChange={(e) => setField('tirePressure', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <div className="slider-lbl">
            <label htmlFor="wetnessRange">Track Wetness</label>
            <strong style={{ color: setup.trackWetness > 20 ? '#38bdf8' : undefined }}>
              {setup.trackWetness}%
            </strong>
          </div>
          <input
            id="wetnessRange"
            type="range"
            min={0}
            max={100}
            step={5}
            value={setup.trackWetness}
            onChange={(e) => setField('trackWetness', Number(e.target.value))}
          />
        </div>
      </div>

      <div className="compound-section">
        <span className="section-mini-lbl">TIRE COMPOUND</span>
        <div className="compound-grid" role="radiogroup" aria-label="Tire compound selector">
          {COMPOUNDS.map((c) => {
            const spec = COMPOUND_SPECS[c];
            const active = setup.compound === c;
            return (
              <button
                key={c}
                type="button"
                className={`comp-btn ${active ? 'active' : ''}`}
                onClick={() => setField('compound', c)}
              >
                <i className="comp-ring" style={{ borderColor: spec.color }} />
                <span>{c}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="compound-section">
        <span className="section-mini-lbl">F1 TEAM CHASSIS (DOWNLOADED GLBS)</span>
        <div className="compound-grid">
          {(
            [
              ['redbull', 'Red Bull', '#ef4444'],
              ['mercedes', 'Mercedes', '#14b8a6'],
              ['mclaren', 'McLaren', '#f97316'],
              ['williams', 'Williams', '#3b82f6'],
            ] as const
          ).map(([id, label, color]) => (
            <button
              key={id}
              type="button"
              className={`comp-btn ${livery === id ? 'active' : ''}`}
              onClick={() => onLiveryChange(id)}
            >
              <i className="comp-ring" style={{ borderColor: color }} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="setup-explain-box">
        <span className="section-mini-lbl">{teamSpec.shortName.toUpperCase()} CHASSIS PROFILE</span>
        <p style={{ color: '#e2e8f0', marginBottom: '0.35rem' }}>{teamSpec.summary}</p>
        <span className="section-mini-lbl">ENGINEERING TAKEAWAY</span>
        {prediction.explanation.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </aside>
  );
};
