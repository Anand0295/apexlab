# ApexLab — Browser-Based Race Engineering Simulator

An interactive, client-side race engineering simulator built with React, TypeScript, Vite, Three.js, React Three Fiber, Drei, and Recharts. Designed as a simplified educational model for exploring car setup, live telemetry, aerodynamics, and race strategy.

## Features

- **Garage:** Rotatable 3D open-wheel race car (`Vortex Racing Engineering`) with clickable components (`frontWing`, `rearWing`, `floor`, `sidepods`, `suspension`, `brakes`, `tires`) and plain-English engineering explanations.
- **Circuit:** Real-time 60 FPS driving loop around a closed-loop circuit (`Apexia International Ring`) with corner braking, straight-line acceleration, camera modes (`Chase`, `Overhead`, `Trackside`), `Pause/Restart`, and `1x / 2x / 4x` simulation speeds.
- **Wind Tunnel:** Animated 3D airflow particles colored by velocity, `Streamlines` and `Smoke` modes, scaled Downforce and Drag force arrows, camera presets, and live aero balance metrics.
- **Strategy:** Build and compare 3 race strategies (`Soft`, `Medium`, `Hard`, `Intermediate`, `Wet`), adjust pit stop laps, race distance, and changing weather (rain), view lap-by-lap gap charts, and run the 1-stop / 2-stop strategy optimizer.
- **Guided Demo:** Automated tour stepping through Garage, Circuit, Wind Tunnel, and Strategy.

## Installation

```bash
npm install
npm run dev
```

## Production Build & Preview

```bash
npm run build
npm run preview
```

## Architecture

- `src/simulation/physics.ts` — Unified aerodynamic ($v^2$), tire grip/wear/temperature/wetness, brake lockup, track curvature, and race strategy optimization model.
- `src/components/RaceCar3D.tsx` — Procedural 3D open-wheel car geometry with dynamic wing pitch and compound-colored tire sidewalls.
- `src/components/GarageView.tsx`, `CircuitView.tsx`, `WindTunnelView.tsx`, `StrategyView.tsx` — Four core simulation views sharing one state & physics model.
- `src/components/CarSetupPanel.tsx`, `TelemetryPanel.tsx`, `TelemetryCharts.tsx` — Persistent left setup controls, right telemetry channel, and Recharts live graphs.

## Deployment (Vercel / Static Host)

Push to GitHub (including `package.json` and `package-lock.json`) and deploy using the Vite preset (`npm run build` -> `dist`).

## Live App

- Live Demo: https://anand0295.github.io/apexlab/
