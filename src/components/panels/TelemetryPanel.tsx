import { Activity, Download } from 'lucide-react';
import React from 'react';
import { COMPOUND_SPECS, formatLapTime } from '../../sim/physicsModel';
import type { CarSetup, LivePhysicsState, TelemetrySample } from '../../sim/types';

interface TelemetryPanelProps {
  telemetry: LivePhysicsState;
  setup: CarSetup;
  history: TelemetrySample[];
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({ telemetry, setup, history }) => {
  const spec = COMPOUND_SPECS[setup.compound];

  const handleExportCsv = () => {
    if (!history.length) return;
    const header = 't_s,speed_kmh,throttle_pct,brake_pct,fl_temp_c,fr_temp_c,rl_temp_c,rr_temp_c\n';
    const rows = history
      .map((s) => `${s.t},${s.speed},${s.throttle},${s.brake},${s.flTemp},${s.frTemp},${s.rlTemp},${s.rrTemp}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'apexlab-simulated-telemetry.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const getTempClass = (t: number) => {
    if (t < spec.optTempMin) return 'cold';
    if (t > spec.optTempMax) return 'hot';
    return 'opt';
  };

  return (
    <aside className="side-panel telemetry-panel" aria-label="Live Telemetry">
      <div className="panel-head">
        <div className="panel-title-row">
          <Activity size={15} className="accent-icon" />
          <h2>LIVE TELEMETRY</h2>
        </div>
        <span className="sim-tag">SIMULATED</span>
      </div>

      {/* Primary Speed + Gear Hero */}
      <div className="speed-gear-card">
        <div className="speed-block">
          <span className="metric-lbl">SPEED</span>
          <div className="speed-val">{Math.round(telemetry.speedKmh)}</div>
          <span className="unit">KM/H</span>
        </div>
        <div className="gear-block">
          <span className="metric-lbl">GEAR</span>
          <div className="gear-val">{telemetry.gear}</div>
          <span className="rpm-txt">{telemetry.rpm.toLocaleString()} RPM</span>
        </div>
      </div>

      {/* RPM Bar */}
      <div className="rpm-bar-track" aria-hidden="true">
        <div
          className="rpm-bar-fill"
          style={{ width: `${Math.min(100, Math.max(10, ((telemetry.rpm - 7000) / 6200) * 100))}%` }}
        />
      </div>

      {/* Pedals & G-Forces */}
      <div className="pedal-grid">
        <div className="bar-item">
          <div className="bar-lbl">
            <span>THROTTLE</span>
            <strong>{telemetry.throttlePct}%</strong>
          </div>
          <div className="bar-bg">
            <div className="bar-fill green" style={{ width: `${telemetry.throttlePct}%` }} />
          </div>
        </div>
        <div className="bar-item">
          <div className="bar-lbl">
            <span>BRAKE</span>
            <strong>{telemetry.brakePct}%</strong>
          </div>
          <div className="bar-bg">
            <div className="bar-fill red" style={{ width: `${telemetry.brakePct}%` }} />
          </div>
        </div>
      </div>

      {telemetry.frontLockup && (
        <div className="lockup-warn">FRONT LOCKUP ACTIVE · REDUCE FRONT BIAS</div>
      )}
      {telemetry.inPitLane && (
        <div
          className="lockup-warn"
          style={{ background: 'rgba(245, 158, 11, 0.16)', borderColor: '#f59e0b', color: '#fbbf24' }}
        >
          {telemetry.pitPhase === 'box'
            ? `PIT BOX STOP · ${(telemetry.pitBoxTimerS ?? 0).toFixed(1)}s TO RELEASE`
            : 'PIT LANE · 80 KM/H SPEED LIMITER ACTIVE'}
        </div>
      )}

      <div className="mini-kpi-grid">
        <div className="mini-kpi">
          <span>LONG G</span>
          <strong>{telemetry.lonG >= 0 ? '+' : ''}{telemetry.lonG.toFixed(2)} g</strong>
        </div>
        <div className="mini-kpi">
          <span>LAT G</span>
          <strong>{Math.abs(telemetry.latG).toFixed(2)} g</strong>
        </div>
        <div className="mini-kpi">
          <span>TIRE WEAR</span>
          <strong>{telemetry.tireWearPct.toFixed(1)}%</strong>
        </div>
        <div className="mini-kpi">
          <span>FUEL LOAD</span>
          <strong>{telemetry.fuelKg.toFixed(1)} kg</strong>
        </div>
        <div className="mini-kpi" style={{ gridColumn: '1 / -1' }}>
          <span>DRS AERO FLAP</span>
          <strong style={{ color: telemetry.drsActive ? '#22c55e' : '#94a3b8' }}>
            {telemetry.drsActive ? 'DRS OPEN (-16% DRAG)' : 'CLOSED (CORNER / WET)'}
          </strong>
        </div>
      </div>

      {/* 4-Wheel Tire Temperatures + Target Window */}
      <div className="tire-grid-card">
        <div className="tire-card-head">
          <span className="section-mini-lbl">TIRE TEMPS (°C)</span>
          <span className="window-lbl">
            Window: {spec.optTempMin}–{spec.optTempMax}°C
          </span>
        </div>
        <div className="wheel-grid">
          {([
            ['FL', telemetry.tireTemps.fl],
            ['FR', telemetry.tireTemps.fr],
            ['RL', telemetry.tireTemps.rl],
            ['RR', telemetry.tireTemps.rr],
          ] as const).map(([label, temp]) => (
            <div key={label} className={`wheel-box ${getTempClass(temp)}`}>
              <span>{label}</span>
              <strong>{temp.toFixed(0)}°C</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Sectors & Lap Timing */}
      <div className="timing-card">
        <div className="tire-card-head">
          <span className="section-mini-lbl">TIMING · LAP {telemetry.lapNumber}</span>
          <span className="window-lbl">Sector {telemetry.currentSector}</span>
        </div>
        <div className="sector-row">
          {([0, 1, 2] as const).map((idx) => (
            <div
              key={idx}
              className={`sector-pill ${telemetry.currentSector === idx + 1 ? 'active' : ''}`}
            >
              <span>S{idx + 1}</span>
              <strong>
                {telemetry.sectorTimes[idx] !== null
                  ? telemetry.sectorTimes[idx]!.toFixed(2) + 's'
                  : telemetry.currentSector === idx + 1
                  ? telemetry.sectorElapsedS.toFixed(1) + 's'
                  : '--.--'}
              </strong>
            </div>
          ))}
        </div>

        <div className="lap-times-rows">
          <div>
            <span>CURRENT LAP</span>
            <strong>{formatLapTime(telemetry.lapElapsedS)}</strong>
          </div>
          <div>
            <span>LAST LAP</span>
            <strong>{formatLapTime(telemetry.lastLapS)}</strong>
          </div>
          <div>
            <span>BEST LAP</span>
            <strong style={{ color: '#22c55e' }}>{formatLapTime(telemetry.bestLapS)}</strong>
          </div>
        </div>
      </div>

      <button
        type="button"
        className="reset-btn"
        style={{ width: '100%', justifyContent: 'center', padding: '0.45rem' }}
        onClick={handleExportCsv}
      >
        <Download size={13} />
        Export Telemetry CSV ({history.length} pts)
      </button>
    </aside>
  );
};
