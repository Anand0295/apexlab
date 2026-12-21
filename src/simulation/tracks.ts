import * as THREE from "three";

export interface CircuitSpec {
  id: string;
  name: string;
  country: string;
  lengthKm: number;
  baseLapSec: number;
  nightRace?: boolean;
  points: [number, number][];
}

export const WORLD_CIRCUITS: CircuitSpec[] = [
  { id: "bahrain", name: "Bahrain International Circuit", country: "Bahrain", lengthKm: 5.412, baseLapSec: 91.2, nightRace: true, points: [[-42, 20], [28, 20], [42, 10], [24, -4], [38, -22], [10, -26], [-12, -10], [-36, -24], [-48, -4]] },
  { id: "jeddah", name: "Jeddah Corniche Circuit", country: "Saudi Arabia", lengthKm: 6.174, baseLapSec: 89.4, nightRace: true, points: [[-50, 12], [-12, 18], [16, 10], [48, 20], [54, 4], [22, -8], [-10, -14], [-42, -22], [-54, -6]] },
  { id: "melbourne", name: "Albert Park Circuit", country: "Australia", lengthKm: 5.278, baseLapSec: 78.6, points: [[-38, 18], [18, 22], [44, 14], [40, -12], [14, -22], [-6, -12], [-28, -24], [-46, -8]] },
  { id: "suzuka", name: "Suzuka International Racing Course", country: "Japan", lengthKm: 5.807, baseLapSec: 89.8, points: [[-44, 16], [16, 22], [38, 12], [18, -2], [42, -20], [10, -28], [-14, -8], [-38, -24], [-48, -4]] },
  { id: "shanghai", name: "Shanghai International Circuit", country: "China", lengthKm: 5.451, baseLapSec: 94.1, points: [[-44, 22], [22, 22], [46, 14], [32, -4], [40, -22], [8, -24], [-18, -14], [-40, -20], [-48, 4]] },
  { id: "miami", name: "Miami International Autodrome", country: "USA", lengthKm: 5.412, baseLapSec: 88.9, points: [[-42, 18], [20, 20], [46, 8], [30, -12], [6, -24], [-22, -20], [-36, -8], [-46, 8]] },
  { id: "imola", name: "Autodromo Enzo e Dino Ferrari", country: "Italy", lengthKm: 4.909, baseLapSec: 76.4, points: [[-40, 14], [14, 22], [42, 12], [36, -14], [12, -22], [-18, -18], [-42, -10]] },
  { id: "monaco", name: "Circuit de Monaco", country: "Monaco", lengthKm: 3.337, baseLapSec: 72.1, points: [[-30, 14], [12, 18], [32, 10], [26, -8], [8, -18], [-14, -14], [-28, -22], [-36, -4]] },
  { id: "montreal", name: "Circuit Gilles Villeneuve", country: "Canada", lengthKm: 4.361, baseLapSec: 73.2, points: [[-44, 10], [18, 16], [46, 10], [38, -10], [4, -16], [-32, -14], [-46, -2]] },
  { id: "barcelona", name: "Circuit de Barcelona-Catalunya", country: "Spain", lengthKm: 4.657, baseLapSec: 75.8, points: [[-40, 18], [24, 18], [44, 8], [34, -16], [10, -22], [-16, -12], [-38, -22], [-46, 2]] },
  { id: "austria", name: "Red Bull Ring", country: "Austria", lengthKm: 4.318, baseLapSec: 65.4, points: [[-36, 16], [22, 20], [40, 6], [24, -18], [-10, -20], [-38, -8]] },
  { id: "silverstone", name: "Silverstone Circuit", country: "Great Britain", lengthKm: 5.891, baseLapSec: 87.5, points: [[-42, 20], [20, 24], [46, 12], [38, -16], [14, -26], [-12, -16], [-34, -24], [-48, -2]] },
  { id: "hungary", name: "Hungaroring", country: "Hungary", lengthKm: 4.381, baseLapSec: 77.9, points: [[-38, 16], [18, 20], [40, 6], [26, -16], [4, -22], [-18, -10], [-36, -20], [-44, 0]] },
  { id: "spa", name: "Circuit de Spa-Francorchamps", country: "Belgium", lengthKm: 7.004, baseLapSec: 105.6, points: [[-52, 22], [18, 28], [52, 16], [44, -18], [16, -28], [-18, -14], [-44, -26], [-56, -4]] },
  { id: "zandvoort", name: "Circuit Zandvoort", country: "Netherlands", lengthKm: 4.259, baseLapSec: 71.8, points: [[-36, 16], [14, 22], [36, 10], [28, -14], [4, -22], [-22, -14], [-38, -4]] },
  { id: "monza", name: "Autodromo Nazionale Monza", country: "Italy", lengthKm: 5.793, baseLapSec: 80.2, points: [[-48, 18], [32, 18], [48, 6], [36, -16], [-12, -18], [-44, -14], [-52, 4]] },
  { id: "baku", name: "Baku City Circuit", country: "Azerbaijan", lengthKm: 6.003, baseLapSec: 101.4, points: [[-52, 18], [34, 18], [48, 6], [36, -18], [10, -24], [-18, -18], [-42, -22], [-54, 0]] },
  { id: "singapore", name: "Marina Bay Street Circuit", country: "Singapore", lengthKm: 4.940, baseLapSec: 91.7, nightRace: true, points: [[-42, 18], [22, 20], [42, 8], [32, -14], [8, -22], [-16, -12], [-36, -20], [-46, 2]] },
  { id: "austin", name: "Circuit of the Americas", country: "USA", lengthKm: 5.513, baseLapSec: 94.6, points: [[-44, 20], [24, 24], [46, 10], [28, -14], [6, -24], [-18, -12], [-38, -22], [-48, 2]] },
  { id: "mexico", name: "Autodromo Hermanos Rodriguez", country: "Mexico", lengthKm: 4.304, baseLapSec: 77.2, points: [[-42, 18], [28, 18], [44, 6], [28, -16], [-8, -20], [-36, -14], [-46, 4]] },
  { id: "interlagos", name: "Autodromo Jose Carlos Pace", country: "Brazil", lengthKm: 4.309, baseLapSec: 70.9, points: [[-38, 18], [18, 20], [40, 6], [24, -18], [-6, -20], [-28, -10], [-42, 2]] },
  { id: "lasvegas", name: "Las Vegas Strip Circuit", country: "USA", lengthKm: 6.201, baseLapSec: 93.8, nightRace: true, points: [[-52, 16], [36, 16], [50, 4], [32, -16], [-18, -18], [-46, -10]] },
  { id: "qatar", name: "Lusail International Circuit", country: "Qatar", lengthKm: 5.419, baseLapSec: 82.7, nightRace: true, points: [[-42, 18], [24, 20], [44, 8], [32, -16], [6, -22], [-22, -16], [-44, 0]] },
  { id: "abudhabi", name: "Yas Marina Circuit", country: "UAE", lengthKm: 5.281, baseLapSec: 84.5, nightRace: true, points: [[-44, 18], [26, 20], [44, 6], [28, -18], [-8, -22], [-38, -14], [-48, 4]] },
];

export function buildCircuitCurve(circuitId: string): THREE.CatmullRomCurve3 {
  const c = WORLD_CIRCUITS.find((w) => w.id === circuitId) ?? WORLD_CIRCUITS[0];
  const pts = c.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  return new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.45);
}
