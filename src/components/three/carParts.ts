import type { CarPartId } from '../../sim/types';

export const CAR_PART_INFO: Record<
  CarPartId,
  { title: string; role: string; sliders: string[]; rule: string }
> = {
  frontWing: {
    title: 'Front Wing Assembly',
    role: 'Generates front axle downforce (~30% of total) and directs clean airflow around the front tires and toward the Venturi floor tunnels.',
    sliders: ['Front Wing Angle (°)'],
    rule: 'Increasing angle raises front downforce and corner turn-in bite, while shifting Aero Balance forward and adding drag at v².',
  },
  rearWing: {
    title: 'Rear Wing & Upper Flap',
    role: 'Creates rear stability downforce (~34% of total) to plant the rear axle through fast sweeps and under hard acceleration.',
    sliders: ['Rear Wing Angle (°)'],
    rule: 'Higher rear wing angle stabilizes the rear in corners and grows with speed squared (v²), but carries the largest drag penalty on straights.',
  },
  floor: {
    title: 'Venturi Floor & Rear Diffuser',
    role: 'Accelerates air underneath the chassis via ground effect, generating ~50%+ of the car’s total downforce with minimal drag.',
    sliders: ['Suspension Stiffness'],
    rule: 'Stiffer suspension keeps ride height close to the track for strong Venturi suction without excessive porpoising.',
  },
  sidepods: {
    title: 'Undercut Sidepods & Engine Cover',
    role: 'Channels cooling air through the power-unit radiators while carving an undercut channel that feeds the rear diffuser.',
    sliders: ['Front Wing Angle', 'Rear Wing Angle'],
    rule: 'Balances radiator drag with clean airflow attachment over the rear bodywork at 200–340 km/h.',
  },
  suspension: {
    title: 'Pushrod Double-Wishbone Suspension',
    role: 'Controls pitch under braking, roll in corners, and vertical platform height so the Venturi floor stays in its aerodynamic sweet spot.',
    sliders: ['Suspension Stiffness'],
    rule: 'Overly soft setups roll and lose aero efficiency; overly stiff setups skip over kerbs and hurt mechanical grip.',
  },
  brakes: {
    title: 'Carbon-Carbon Brake Discs & Ducts',
    role: 'Converts kinetic energy above 300 km/h into thermal energy, peaking past 900°C into heavy braking zones.',
    sliders: ['Brake Balance (% Front)'],
    rule: 'Pushing Brake Balance past 59.5% front triggers front wheel lockups, reducing braking deceleration and spiking front tire temps.',
  },
  tires: {
    title: '18-Inch Racing Tires',
    role: 'The four small rubber contact patches that deliver all acceleration, braking, and lateral cornering grip.',
    sliders: ['Tire Compound', 'Tire Pressure (psi)', 'Track Wetness (%)'],
    rule: 'Softer compounds grip harder and wear faster; cold/overheated tires lose grip; rain strips slick grip sharply.',
  },
};
