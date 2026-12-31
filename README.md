# ApexLab — Interactive Motorsport Race Engineering Simulator

**Live 3D Web App:** [https://anand0295.github.io/ApexLab/](https://anand0295.github.io/ApexLab/)  
**Pit-Wall Telemetry Suite:** [https://anand0295.github.io/F1-Race-Engineering-Command-Centre/](https://anand0295.github.io/F1-Race-Engineering-Command-Centre/)

ApexLab is a fully client-side, interactive 3D motorsport race engineering simulator built with **React**, **TypeScript**, **Vite**, **Three.js / React Three Fiber / Drei**, and **Recharts**. Users step into the role of a race engineer to explore aerodynamics, vehicle setup, live telemetry, and race strategy on the fictional **5.24 km ApexLab Circuit** across four downloadable 3D team GLB chassis (**Red Bull**, **Mercedes-AMG**, **McLaren**, and **Williams**).

> **Educational Note:** All telemetry, aerodynamic forces, and lap predictions shown in ApexLab are **simulated** using a unified educational physics model and fictional teams/liveries. They do not represent real Formula 1 telemetry or teams.

---

## Features & Views

1. **Garage Inspection Bay**
   - Loads real downloaded open-wheel 3D race car `.glb` chassis assets (`chassis-navy.glb`, `chassis-silver.glb`, `chassis-mclaren.glb`, and `chassis-williams.glb`, decoded locally via Drei + MeshoptDecoder) with normalized 5.4m track proportions and rotatable orbit controls.
   - Clickable 3D inspection zones (`Front Wing`, `Rear Wing`, `Venturi Floor`, `Undercut Sidepods`, `Pushrod Suspension`, `Carbon Brakes`, `18-Inch Tires`) with plain-English engineering explanations and setup linkages.
2. **Circuit Real-Time Simulation**
   - Closed 5.24 km procedural 3D circuit (`CircuitTrack3D.tsx`) with main straight, heavy braking hairpins, high-speed S-curves, elevation changes, apex kerbs, and dynamic wet-asphalt reflection.
   - Four camera modes (`Chase Cam`, `T-Cam Onboard`, `Helicopter`, `Trackside TV`), `Pause / Resume`, `Restart`, and `1x / 2x / 4x` playback speeds.
3. **Wind Tunnel ($v^2$ Aero Solver)**
   - Animated 3D airflow particles colored by local flow speed, toggleable **Streamlines**, **Smoke Flow**, and **Aero Force Arrows** scaling with $v^2$.
   - Live Downforce (`N` / `kgf`), Drag (`N`), Aero Balance (`% Front`), and L/D efficiency calculations.
4. **Race Strategy Simulator & Optimizer**
   - Side-by-side comparison of three multi-stint race plans (`Plan A`, `Plan B`, `Plan C`) supporting `Soft`, `Medium`, `Hard`, `Intermediate`, and `Wet` compounds across `Dry`, `Dry -> Rain`, and `Wet -> Drying` weather scenarios.
   - Lap-by-lap cumulative gap chart and an automated **1-Stop & 2-Stop Optimizer**.
5. **Guided Demo**
   - One-click automated showcase touring the Garage, Car Setup impact, 2x Circuit hot lap, Wind Tunnel aero forces, and Strategy Optimizer.

---

## Unified Physics & Simulation Rules

Every view shares a single deterministic physics model (`src/sim/physicsModel.ts`):

1. **Wing Downforce vs. Drag:** Increasing front/rear wing angles increases both aerodynamic downforce ($C_L A$) and drag ($C_D A$), making corners faster and straights slower.
2. **$v^2$ Aerodynamic Scaling:** Both downforce and drag grow quadratically with speed: $F = \frac{1}{2}\rho v^2 C A$.
3. **Compound Trade-off:** Softer tires yield higher base mechanical grip ($\mu$) and wear faster per lap.
4. **Thermal Window:** Each tire compound operates best within a target temperature band and loses grip when too cold or overheated.
5. **Fuel Mass Effect:** Higher fuel loads increase total car mass (`798 kg + fuel`), slowing acceleration and cornering speed.
6. **Front Brake Lockup:** Setting front brake balance above `59.5%` locks the front tires under heavy braking, increasing braking distance and spiking front tire temperatures.
7. **Track Wetness:** Rain drastically lowers slick tire grip; `Intermediate` and `Wet` compounds preserve wet grip while overheating if run on dry asphalt.

---

## Architecture

```text
src/
├── sim/
│   ├── types.ts          # Shared TypeScript interfaces
│   ├── track.ts          # Procedural Catmull-Rom 5.24 km circuit & curvature table
│   └── physicsModel.ts   # Single consistent aero, tire, real-time car, and strategy model
├── components/
│   ├── three/
│   │   ├── RaceCar3D.tsx      # Original procedural 3D chassis & clickable aero parts
│   │   ├── CircuitTrack3D.tsx # Extruded circuit mesh + 60 FPS car loop & cameras
│   │   └── WindTunnel3D.tsx   # Instanced airflow particles, streamlines & force arrows
│   ├── panels/
│   │   ├── SetupPanel.tsx     # Left setup sliders + baseline delta & impact notes
│   │   ├── TelemetryPanel.tsx # Right live telemetry readout & sector/lap timing
│   │   └── TelemetryCharts.tsx# Bounded ~10 Hz Recharts Speed, Pedals & Tire Temp graphs
│   └── views/
│       ├── GarageView.tsx
│       ├── CircuitView.tsx
│       ├── WindTunnelView.tsx
│       └── StrategyView.tsx
└── App.tsx               # 3-column pit-wall layout, 10 Hz chart throttling & Guided Demo
```

- **Performance Design:** Vehicle dynamics run at 60 FPS inside a mutable `useRef` loop (`physicsRef`) outside React state; UI telemetry cards and bounded Recharts traces (`110` samples max) snapshot cleanly at **10 Hz** (`100 ms`).

---

## Installation & Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Production Build & Static Deployment

ApexLab uses relative asset paths (`base: './'` in `vite.config.ts`) and requires no backend server.

```bash
npm run build
```

Deploy the generated `dist/` folder directly to **GitHub Pages**, **Vercel**, **Netlify**, or **Cloudflare Pages** (or preview locally via `npm run preview`).
