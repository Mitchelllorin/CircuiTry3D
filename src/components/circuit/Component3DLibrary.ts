import type { InternalLayer } from '../../data/componentCompositions';

export type { InternalLayer };

/**
 * What a surface is MADE OF.
 *
 * One material across a whole object is the signature of a toy — because that
 * is literally what an injection-moulded toy is: one plastic, one finish,
 * different colours. Real hardware reads as real largely because unlike
 * materials sit next to each other: matte ceramic against glossy lacquer
 * against dull tinned metal, each catching the light in its own way.
 *
 * A shape declares what it is; the renderer decides what that means in PBR
 * terms (see SURFACE_FINISHES). Kept as a NAME rather than raw roughness and
 * metalness numbers so the library stays a description of the part and the
 * look can be re-tuned in one place for every component at once.
 */
export type SurfaceFinish =
  | "ceramic"
  | "lacquer"
  | "epoxy"
  | "plastic"
  | "metal"
  | "tinnedMetal"
  | "glass"
  | "paintedMetal";

/** PBR values per finish. Tuned against the arena's RoomEnvironment IBL. */
export const SURFACE_FINISHES: Record<
  SurfaceFinish,
  { metalness: number; roughness: number }
> = {
  // The unglazed body of a metal-film resistor: chalky, almost no specular.
  ceramic: { metalness: 0.02, roughness: 0.82 },
  // The colour bands. Sprayed lacquer over that ceramic, so noticeably
  // glossier than what it sits on — the CONTRAST is the whole point.
  lacquer: { metalness: 0.03, roughness: 0.34 },
  // Moulded epoxy body (diodes, small transistors): semi-matte, slightly waxy.
  epoxy: { metalness: 0.04, roughness: 0.52 },
  // Injection-moulded housings, connector bodies.
  plastic: { metalness: 0.03, roughness: 0.46 },
  // Bare metal: can housings, screening cans.
  metal: { metalness: 0.92, roughness: 0.31 },
  // Component leads. Tinned copper is dull — a mirror finish here is one of
  // the loudest wrong notes on an otherwise good part.
  tinnedMetal: { metalness: 0.88, roughness: 0.34 },
  // Lenses and envelopes.
  glass: { metalness: 0.0, roughness: 0.08 },
  // Painted metal cases, heatsink tabs.
  paintedMetal: { metalness: 0.35, roughness: 0.42 },
};

export type Component3DGeometry = {
  type: string;
  label: string;
  description: string;
  geometry: {
    shapes: Array<{
      type: 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus';
      position: [number, number, number];
      rotation?: [number, number, number];
      scale?: [number, number, number];
      color?: string;
      opacity?: number;
      /** What this surface is made of. Defaults to a mid plastic. */
      finish?: SurfaceFinish;
    }>;
    leads: Array<{
      position: [number, number, number];
      length: number;
      radius: number;
      color?: string;
    }>;
    /**
     * Internal layer geometry used in cutaway / exploded 3D view.
     * Populated from COMPONENT_COMPOSITIONS.internalLayers so that the
     * 3D viewer can show material cross-sections when cutaway mode is active.
     */
    internalLayers?: InternalLayer[];
  };
};

export const COMPONENT_3D_LIBRARY: Component3DGeometry[] = [
  {
    type: 'resistor',
    label: 'Resistor',
    description: 'Standard axial resistor with color bands',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.15, 1.0, 0.15],
          color: '#cfc3a8',
          finish: 'ceramic',
        },
        {
          type: 'cylinder',
          position: [-0.3, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.16, 0.1, 0.16],
          color: '#8e2b22',
          finish: 'lacquer',
        },
        {
          type: 'cylinder',
          position: [-0.1, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.16, 0.1, 0.16],
          color: '#3f6b3a',
          finish: 'lacquer',
        },
        {
          type: 'cylinder',
          position: [0.1, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.16, 0.1, 0.16],
          color: '#2f4a7a',
          finish: 'lacquer',
        },
        {
          type: 'cylinder',
          position: [0.3, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.16, 0.1, 0.16],
          color: '#b08d3a',
          finish: 'lacquer',
        },
        {
          type: 'cylinder',
          position: [-0.6, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.05, 0.8, 0.05],
          color: '#b9bcc0',
          finish: 'tinnedMetal',
        },
        {
          type: 'cylinder',
          position: [0.6, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.05, 0.8, 0.05],
          color: '#b9bcc0',
          finish: 'tinnedMetal',
        },
      ],
      leads: [],
    },
  },
  {
    type: 'capacitor',
    label: 'Capacitor (Electrolytic)',
    description: 'Polarized electrolytic capacitor',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [0.4, 0.8, 0.4],
          color: '#2C5F8D',
        },
        {
          type: 'cylinder',
          position: [0, 0.45, 0],
          scale: [0.35, 0.05, 0.35],
          color: '#1A1A1A',
        },
      ],
      leads: [
        { position: [0, -0.5, 0], length: 0.4, radius: 0.02, color: '#C0C0C0' },
        { position: [0, 0.5, 0], length: 0.4, radius: 0.02, color: '#FFD700' },
      ],
    },
  },
  {
    type: 'capacitor-ceramic',
    label: 'Capacitor (Ceramic)',
    description: 'Non-polarized ceramic disc capacitor',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0, 0],
          rotation: [Math.PI / 2, 0, 0],
          scale: [0.5, 0.15, 0.5],
          color: '#E8B76C',
        },
      ],
      leads: [
        { position: [0, -0.3, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
        { position: [0, 0.3, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'diode',
    label: 'Diode',
    description: 'Standard rectifier diode with cathode band',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.25, 1.0, 0.25],
          color: '#1A1A1A',
        },
        {
          type: 'cylinder',
          position: [0.35, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.26, 0.12, 0.26],
          color: '#C0C0C0',
        },
      ],
      leads: [
        { position: [-0.65, 0, 0], length: 0.4, radius: 0.02, color: '#C0C0C0' },
        { position: [0.65, 0, 0], length: 0.4, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'led',
    label: 'LED',
    description: 'Light emitting diode',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0.3, 0],
          rotation: [0, 0, 0],
          scale: [0.35, 0.5, 0.35],
          color: '#FF4444',
          opacity: 0.7,
        },
        {
          type: 'sphere',
          position: [0, 0.6, 0],
          scale: [0.35, 0.25, 0.35],
          color: '#FF4444',
          opacity: 0.7,
        },
      ],
      leads: [
        { position: [-0.15, -0.3, 0], length: 0.5, radius: 0.02, color: '#C0C0C0' },
        { position: [0.15, -0.3, 0], length: 0.5, radius: 0.02, color: '#FFD700' },
      ],
    },
  },
  {
    type: 'transistor-bjt',
    label: 'BJT Transistor (TO-92)',
    description: 'Bipolar junction transistor in TO-92 package',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0.3, 0],
          rotation: [0, 0, 0],
          scale: [0.4, 0.5, 0.2],
          color: '#1A1A1A',
        },
      ],
      leads: [
        { position: [-0.2, -0.3, 0], length: 0.5, radius: 0.02, color: '#C0C0C0' },
        { position: [0, -0.3, 0], length: 0.5, radius: 0.02, color: '#C0C0C0' },
        { position: [0.2, -0.3, 0], length: 0.5, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'transistor-bjt-npn',
    label: 'NPN Transistor (TO-92)',
    description: 'NPN bipolar junction transistor with Collector, Base, Emitter pins',
    geometry: {
      shapes: [
        // Main TO-92 plastic body (half-cylinder shape)
        {
          type: 'cylinder',
          position: [0, 0.32, 0],
          rotation: [0, 0, 0],
          scale: [0.38, 0.52, 0.22],
          color: '#1A1A1A',
        },
        // Flat face of TO-92
        {
          type: 'box',
          position: [0, 0.32, -0.08],
          scale: [0.34, 0.48, 0.04],
          color: '#2A2A2A',
        },
        // Pin 1 indicator dot
        {
          type: 'sphere',
          position: [-0.12, 0.55, 0.1],
          scale: [0.04, 0.02, 0.04],
          color: '#FFFFFF',
        },
        // "NPN" marking simulation (small raised area)
        {
          type: 'box',
          position: [0, 0.45, 0.12],
          scale: [0.15, 0.08, 0.01],
          color: '#3A3A3A',
        },
      ],
      leads: [
        { position: [-0.2, -0.25, 0], length: 0.55, radius: 0.022, color: '#C0C0C0' }, // Emitter
        { position: [0, -0.25, 0], length: 0.55, radius: 0.022, color: '#C0C0C0' },    // Base
        { position: [0.2, -0.25, 0], length: 0.55, radius: 0.022, color: '#C0C0C0' },  // Collector
      ],
    },
  },
  {
    type: 'transistor-bjt-pnp',
    label: 'PNP Transistor (TO-92)',
    description: 'PNP bipolar junction transistor with Emitter, Base, Collector pins',
    geometry: {
      shapes: [
        // Main TO-92 plastic body (half-cylinder shape)
        {
          type: 'cylinder',
          position: [0, 0.32, 0],
          rotation: [0, 0, 0],
          scale: [0.38, 0.52, 0.22],
          color: '#1F1F2A',
        },
        // Flat face of TO-92
        {
          type: 'box',
          position: [0, 0.32, -0.08],
          scale: [0.34, 0.48, 0.04],
          color: '#2A2A3A',
        },
        // Pin 1 indicator dot (red for PNP distinction)
        {
          type: 'sphere',
          position: [-0.12, 0.55, 0.1],
          scale: [0.04, 0.02, 0.04],
          color: '#FF6B6B',
        },
        // "PNP" marking simulation
        {
          type: 'box',
          position: [0, 0.45, 0.12],
          scale: [0.15, 0.08, 0.01],
          color: '#3A3A4A',
        },
      ],
      leads: [
        { position: [-0.2, -0.25, 0], length: 0.55, radius: 0.022, color: '#C0C0C0' }, // Emitter
        { position: [0, -0.25, 0], length: 0.55, radius: 0.022, color: '#C0C0C0' },    // Base
        { position: [0.2, -0.25, 0], length: 0.55, radius: 0.022, color: '#C0C0C0' },  // Collector
      ],
    },
  },
  {
    type: 'darlington-pair',
    label: 'Darlington Pair (TO-220)',
    description: 'Darlington transistor pair for high current gain applications',
    geometry: {
      shapes: [
        // TO-220 plastic body
        {
          type: 'box',
          position: [0, 0.42, 0],
          scale: [0.85, 0.65, 0.32],
          color: '#1A1A1A',
        },
        // Metal heatsink tab
        {
          type: 'box',
          position: [0, 0.88, 0.16],
          scale: [0.9, 0.32, 0.025],
          color: '#A8A8A8',
        },
        // Mounting hole in heatsink
        {
          type: 'cylinder',
          position: [0, 0.95, 0.16],
          rotation: [Math.PI / 2, 0, 0],
          scale: [0.1, 0.04, 0.1],
          color: '#4A4A4A',
        },
        // Internal marking (TIP series style)
        {
          type: 'box',
          position: [0, 0.55, 0.17],
          scale: [0.4, 0.2, 0.01],
          color: '#2A2A2A',
        },
        // Dual transistor symbol indicator (two dots)
        {
          type: 'sphere',
          position: [-0.15, 0.35, 0.17],
          scale: [0.05, 0.03, 0.02],
          color: '#4A90D9',
        },
        {
          type: 'sphere',
          position: [0.15, 0.35, 0.17],
          scale: [0.05, 0.03, 0.02],
          color: '#4A90D9',
        },
      ],
      leads: [
        { position: [-0.28, -0.08, 0], length: 0.45, radius: 0.035, color: '#C0C0C0' }, // Base
        { position: [0, -0.08, 0], length: 0.45, radius: 0.035, color: '#C0C0C0' },     // Collector
        { position: [0.28, -0.08, 0], length: 0.45, radius: 0.035, color: '#C0C0C0' },  // Emitter
      ],
    },
  },
  {
    type: 'transistor-mosfet',
    label: 'MOSFET (TO-220)',
    description: 'Power MOSFET in TO-220 package',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.4, 0],
          scale: [0.8, 0.6, 0.3],
          color: '#1A1A1A',
        },
        {
          type: 'box',
          position: [0, 0.85, 0.15],
          scale: [0.85, 0.3, 0.02],
          color: '#8C8C8C',
        },
      ],
      leads: [
        { position: [-0.25, -0.1, 0], length: 0.4, radius: 0.03, color: '#C0C0C0' },
        { position: [0, -0.1, 0], length: 0.4, radius: 0.03, color: '#C0C0C0' },
        { position: [0.25, -0.1, 0], length: 0.4, radius: 0.03, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'inductor',
    label: 'Inductor',
    description: 'Axial inductor coil',
    geometry: {
      shapes: [
        {
          type: 'torus',
          position: [0, 0, 0],
          scale: [0.4, 0.4, 0.15],
          color: '#8B4513',
        },
      ],
      leads: [
        { position: [-0.6, 0, 0], length: 0.4, radius: 0.02, color: '#B87333' },
        { position: [0.6, 0, 0], length: 0.4, radius: 0.02, color: '#B87333' },
      ],
    },
  },
  {
    type: 'battery',
    label: 'Battery',
    description: 'Unbranded AA alkaline cell',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0, 0],
          scale: [0.36, 1.7, 0.36],
          color: '#2B2B2B',
        },
        {
          type: 'cylinder',
          position: [0, 0.5, 0],
          scale: [0.375, 0.6, 0.375],
          color: '#B06A2A',
        },
        {
          type: 'cylinder',
          position: [0, 0.85, 0],
          scale: [0.38, 0.06, 0.38],
          color: '#B9B9B9',
        },
        {
          type: 'cylinder',
          position: [0, 0.91, 0],
          scale: [0.12, 0.1, 0.12],
          color: '#E0E0E0',
        },
        {
          type: 'cylinder',
          position: [0, -0.85, 0],
          scale: [0.38, 0.06, 0.38],
          color: '#A7A7A7',
        },
      ],
      leads: [],
    },
  },
  {
    type: 'ic-dip8',
    label: 'IC (DIP-8)',
    description: '8-pin dual inline package IC',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.15, 0],
          scale: [0.8, 0.25, 0.4],
          color: '#1A1A1A',
        },
      ],
      leads: [
        { position: [-0.45, -0.05, -0.225], length: 0.15, radius: 0.015, color: '#C0C0C0' },
        { position: [-0.45, -0.05, -0.075], length: 0.15, radius: 0.015, color: '#C0C0C0' },
        { position: [-0.45, -0.05, 0.075], length: 0.15, radius: 0.015, color: '#C0C0C0' },
        { position: [-0.45, -0.05, 0.225], length: 0.15, radius: 0.015, color: '#C0C0C0' },
        { position: [0.45, -0.05, 0.225], length: 0.15, radius: 0.015, color: '#C0C0C0' },
        { position: [0.45, -0.05, 0.075], length: 0.15, radius: 0.015, color: '#C0C0C0' },
        { position: [0.45, -0.05, -0.075], length: 0.15, radius: 0.015, color: '#C0C0C0' },
        { position: [0.45, -0.05, -0.225], length: 0.15, radius: 0.015, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'fuse',
    label: 'Fuse',
    description: 'Glass tube fuse',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.2, 1.0, 0.2],
          color: '#CCCCCC',
          opacity: 0.6,
        },
      ],
      leads: [
        { position: [-0.6, 0, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
        { position: [0.6, 0, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'potentiometer',
    label: 'Potentiometer',
    description: 'Variable resistor',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0.2, 0],
          rotation: [0, 0, 0],
          scale: [0.5, 0.3, 0.5],
          color: '#1A3A5C',
        },
        {
          type: 'cylinder',
          position: [0, 0.6, 0],
          scale: [0.15, 0.2, 0.15],
          color: '#FFD700',
        },
      ],
      leads: [
        { position: [-0.3, -0.1, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
        { position: [0, -0.1, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
        { position: [0.3, -0.1, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'ac_source',
    label: 'AC Source',
    description: 'Alternating current power source',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0.3, 0],
          rotation: [0, 0, 0],
          scale: [0.55, 0.4, 0.55],
          color: '#4A90D9',
        },
        {
          type: 'torus',
          position: [0, 0.3, 0],
          rotation: [Math.PI / 2, 0, 0],
          scale: [0.25, 0.25, 0.08],
          color: '#FFD700',
        },
      ],
      leads: [
        { position: [-0.35, -0.1, 0], length: 0.4, radius: 0.025, color: '#1A1A1A' },
        { position: [0.35, -0.1, 0], length: 0.4, radius: 0.025, color: '#1A1A1A' },
      ],
    },
  },
  {
    type: 'motor',
    label: 'DC Motor',
    description: 'Direct current electric motor',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0.35, 0],
          rotation: [0, 0, 0],
          scale: [0.45, 0.6, 0.45],
          color: '#3D3D3D',
        },
        {
          type: 'cylinder',
          position: [0, 0.75, 0],
          rotation: [0, 0, 0],
          scale: [0.12, 0.25, 0.12],
          color: '#8C8C8C',
        },
        {
          type: 'cylinder',
          position: [0, -0.05, 0],
          rotation: [0, 0, 0],
          scale: [0.48, 0.08, 0.48],
          color: '#5C5C5C',
        },
      ],
      leads: [
        { position: [-0.25, -0.15, 0], length: 0.35, radius: 0.025, color: '#FF4444' },
        { position: [0.25, -0.15, 0], length: 0.35, radius: 0.025, color: '#1A1A1A' },
      ],
    },
  },
  {
    type: 'speaker',
    label: 'Speaker',
    description: 'Audio speaker/buzzer',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0.15, 0],
          rotation: [0, 0, 0],
          scale: [0.5, 0.25, 0.5],
          color: '#2D2D2D',
        },
        {
          type: 'cone',
          position: [0, 0.45, 0],
          rotation: [Math.PI, 0, 0],
          scale: [0.45, 0.35, 0.45],
          color: '#4A4A4A',
        },
        {
          type: 'sphere',
          position: [0, 0.55, 0],
          scale: [0.15, 0.1, 0.15],
          color: '#1A1A1A',
        },
      ],
      leads: [
        { position: [-0.2, -0.15, 0], length: 0.3, radius: 0.02, color: '#FF4444' },
        { position: [0.2, -0.15, 0], length: 0.3, radius: 0.02, color: '#1A1A1A' },
      ],
    },
  },
  {
    type: 'transformer',
    label: 'Transformer',
    description: 'Electromagnetic transformer',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.35, 0],
          scale: [0.8, 0.7, 0.5],
          color: '#4A4A4A',
        },
        {
          type: 'cylinder',
          position: [-0.25, 0.35, 0.28],
          rotation: [Math.PI / 2, 0, 0],
          scale: [0.15, 0.08, 0.15],
          color: '#B87333',
        },
        {
          type: 'cylinder',
          position: [0.25, 0.35, 0.28],
          rotation: [Math.PI / 2, 0, 0],
          scale: [0.15, 0.08, 0.15],
          color: '#B87333',
        },
      ],
      leads: [
        { position: [-0.3, -0.05, -0.2], length: 0.25, radius: 0.02, color: '#B87333' },
        { position: [-0.3, -0.05, 0.2], length: 0.25, radius: 0.02, color: '#B87333' },
        { position: [0.3, -0.05, -0.2], length: 0.25, radius: 0.02, color: '#B87333' },
        { position: [0.3, -0.05, 0.2], length: 0.25, radius: 0.02, color: '#B87333' },
      ],
    },
  },
  {
    type: 'opamp',
    label: 'Op-Amp (DIP-8)',
    description: 'Operational amplifier IC',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.18, 0],
          scale: [0.9, 0.28, 0.45],
          color: '#1A1A1A',
        },
        {
          type: 'sphere',
          position: [-0.35, 0.33, 0],
          scale: [0.08, 0.04, 0.08],
          color: '#2A2A2A',
        },
      ],
      leads: [
        { position: [-0.5, -0.05, -0.25], length: 0.18, radius: 0.015, color: '#C0C0C0' },
        { position: [-0.5, -0.05, -0.08], length: 0.18, radius: 0.015, color: '#C0C0C0' },
        { position: [-0.5, -0.05, 0.08], length: 0.18, radius: 0.015, color: '#C0C0C0' },
        { position: [-0.5, -0.05, 0.25], length: 0.18, radius: 0.015, color: '#C0C0C0' },
        { position: [0.5, -0.05, 0.25], length: 0.18, radius: 0.015, color: '#C0C0C0' },
        { position: [0.5, -0.05, 0.08], length: 0.18, radius: 0.015, color: '#C0C0C0' },
        { position: [0.5, -0.05, -0.08], length: 0.18, radius: 0.015, color: '#C0C0C0' },
        { position: [0.5, -0.05, -0.25], length: 0.18, radius: 0.015, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'switch',
    label: 'Toggle Switch',
    description: 'Single-pole toggle switch',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.15, 0],
          scale: [0.6, 0.25, 0.35],
          color: '#2D2D2D',
        },
        {
          type: 'cylinder',
          position: [0, 0.4, 0],
          rotation: [0.4, 0, 0],
          scale: [0.08, 0.35, 0.08],
          color: '#8C8C8C',
        },
        {
          type: 'sphere',
          position: [0, 0.62, 0.12],
          scale: [0.1, 0.1, 0.1],
          color: '#FFD700',
        },
      ],
      leads: [
        { position: [-0.2, -0.05, 0], length: 0.25, radius: 0.02, color: '#C0C0C0' },
        { position: [0.2, -0.05, 0], length: 0.25, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'lamp',
    label: 'Incandescent Lamp',
    description: 'Light bulb indicator',
    geometry: {
      shapes: [
        {
          type: 'sphere',
          position: [0, 0.45, 0],
          scale: [0.35, 0.45, 0.35],
          color: '#FFFFEE',
          opacity: 0.85,
        },
        {
          type: 'cylinder',
          position: [0, 0.08, 0],
          rotation: [0, 0, 0],
          scale: [0.22, 0.2, 0.22],
          color: '#8C8C8C',
        },
        {
          type: 'cylinder',
          position: [0, -0.08, 0],
          rotation: [0, 0, 0],
          scale: [0.18, 0.08, 0.18],
          color: '#1A1A1A',
        },
      ],
      leads: [
        { position: [0, -0.2, 0], length: 0.25, radius: 0.025, color: '#C0C0C0' },
        { position: [0, -0.2, 0.15], length: 0.25, radius: 0.015, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'zener-diode',
    label: 'Zener Diode',
    description: 'Voltage regulator zener diode',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.22, 0.9, 0.22],
          color: '#1A1A1A',
        },
        {
          type: 'cylinder',
          position: [0.32, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          scale: [0.24, 0.1, 0.24],
          color: '#4A90D9',
        },
      ],
      leads: [
        { position: [-0.6, 0, 0], length: 0.35, radius: 0.02, color: '#C0C0C0' },
        { position: [0.6, 0, 0], length: 0.35, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'relay',
    label: 'Relay',
    description: 'Electromagnetic relay switch',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.35, 0],
          scale: [0.7, 0.55, 0.4],
          color: '#2D4A6B',
        },
        {
          type: 'box',
          position: [0, 0.65, 0],
          scale: [0.55, 0.08, 0.32],
          color: '#1A1A1A',
        },
      ],
      leads: [
        { position: [-0.25, -0.05, -0.15], length: 0.2, radius: 0.02, color: '#C0C0C0' },
        { position: [-0.25, -0.05, 0.15], length: 0.2, radius: 0.02, color: '#C0C0C0' },
        { position: [0.25, -0.05, -0.15], length: 0.2, radius: 0.02, color: '#C0C0C0' },
        { position: [0.25, -0.05, 0.15], length: 0.2, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'crystal',
    label: 'Crystal Oscillator',
    description: 'Quartz crystal oscillator',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.2, 0],
          scale: [0.7, 0.35, 0.2],
          color: '#C0C0C0',
        },
        {
          type: 'box',
          position: [0, 0.2, 0],
          scale: [0.6, 0.28, 0.15],
          color: '#4A90D9',
          opacity: 0.7,
        },
      ],
      leads: [
        { position: [-0.25, -0.05, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
        { position: [0.25, -0.05, 0], length: 0.3, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'photodiode',
    label: 'Photodiode',
    description: 'Light sensitive diode',
    geometry: {
      shapes: [
        {
          type: 'cylinder',
          position: [0, 0.25, 0],
          rotation: [0, 0, 0],
          scale: [0.3, 0.4, 0.3],
          color: '#1A1A1A',
        },
        {
          type: 'cylinder',
          position: [0, 0.5, 0],
          rotation: [0, 0, 0],
          scale: [0.28, 0.08, 0.28],
          color: '#2A5A8A',
          opacity: 0.85,
        },
      ],
      leads: [
        { position: [-0.12, -0.1, 0], length: 0.35, radius: 0.02, color: '#C0C0C0' },
        { position: [0.12, -0.1, 0], length: 0.35, radius: 0.02, color: '#FFD700' },
      ],
    },
  },
  {
    type: 'thermistor',
    label: 'Thermistor',
    description: 'Temperature sensitive resistor',
    geometry: {
      shapes: [
        {
          type: 'sphere',
          position: [0, 0.25, 0],
          scale: [0.3, 0.35, 0.3],
          color: '#8B4513',
        },
        {
          type: 'cylinder',
          position: [0, 0.45, 0],
          rotation: [0, 0, 0],
          scale: [0.08, 0.12, 0.08],
          color: '#654321',
        },
      ],
      leads: [
        { position: [-0.12, -0.1, 0], length: 0.35, radius: 0.02, color: '#C0C0C0' },
        { position: [0.12, -0.1, 0], length: 0.35, radius: 0.02, color: '#C0C0C0' },
      ],
    },
  },
  {
    type: 'voltage-regulator',
    label: 'Voltage Regulator (TO-220)',
    description: 'Three-terminal voltage regulator',
    geometry: {
      shapes: [
        {
          type: 'box',
          position: [0, 0.4, 0],
          scale: [0.75, 0.55, 0.25],
          color: '#1A1A1A',
        },
        {
          type: 'box',
          position: [0, 0.8, 0.12],
          scale: [0.8, 0.25, 0.02],
          color: '#8C8C8C',
        },
        {
          type: 'cylinder',
          position: [0, 0.9, 0.12],
          rotation: [Math.PI / 2, 0, 0],
          scale: [0.08, 0.04, 0.08],
          color: '#4A4A4A',
        },
      ],
      leads: [
        { position: [-0.22, -0.05, 0], length: 0.35, radius: 0.03, color: '#C0C0C0' },
        { position: [0, -0.05, 0], length: 0.35, radius: 0.03, color: '#C0C0C0' },
        { position: [0.22, -0.05, 0], length: 0.35, radius: 0.03, color: '#C0C0C0' },
      ],
    },
  },

  // ─── Flux Capacitor ───────────────────────────────────────────────────────
  // The time-circuit core: three stainless arms converging on a glowing cell,
  // with a machined cap on each arm and a collar where they meet.
  //
  // It is built rather than borrowed, because borrowing is the wrong thing for
  // THIS part in a way it is not for any other: a flux capacitor rendered as
  // the capacitor body it is not would be the one component on the bench that
  // nobody would recognise, and the whole point of putting one on the roster is
  // that it is recognised instantly.
  //
  // The arms sit 120° apart. A cylinder is born along +Y, so rotating one by
  // ±2π/3 about Z swings its axis onto the two lower arms, and its position is
  // the arm's own centre along that axis — 0.3 units out, which puts each arm's
  // end 0.62 from the junction, where the caps sit. The cell itself is the
  // sphere at the junction, and the arena's EMITTERS table lights it (see
  // ArenaScene): it glows on the bench instead of lying there inert.
  {
    type: 'flux-capacitor',
    label: 'Flux Capacitor',
    description: 'Time-circuit core — three arms converging on a glowing cell',
    geometry: {
      shapes: [
        { type: 'sphere', position: [0, 0, 0], scale: [0.2, 0.2, 0.2], color: '#8ff6ff', opacity: 0.9, finish: 'glass' },
        { type: 'cylinder', position: [0, 0.3, 0], scale: [0.08, 0.32, 0.08], color: '#cbd5e1', finish: 'metal' },
        { type: 'cylinder', position: [-0.26, -0.15, 0], rotation: [0, 0, (2 * Math.PI) / 3], scale: [0.08, 0.32, 0.08], color: '#cbd5e1', finish: 'metal' },
        { type: 'cylinder', position: [0.26, -0.15, 0], rotation: [0, 0, -(2 * Math.PI) / 3], scale: [0.08, 0.32, 0.08], color: '#cbd5e1', finish: 'metal' },
        { type: 'cylinder', position: [0, 0.6, 0], scale: [0.1, 0.04, 0.1], color: '#334155', finish: 'paintedMetal' },
        { type: 'cylinder', position: [-0.52, -0.3, 0], rotation: [0, 0, (2 * Math.PI) / 3], scale: [0.1, 0.04, 0.1], color: '#334155', finish: 'paintedMetal' },
        { type: 'cylinder', position: [0.52, -0.3, 0], rotation: [0, 0, -(2 * Math.PI) / 3], scale: [0.1, 0.04, 0.1], color: '#334155', finish: 'paintedMetal' },
        { type: 'cylinder', position: [0, 0, 0], scale: [0.12, 0.07, 0.12], color: '#94a3b8', finish: 'metal' },
      ],
      leads: [
        { position: [0, -0.62, 0], length: 0.34, radius: 0.03, color: '#C0C0C0' },
      ],
    },
  },

  // ─── Continuum Transfunctioner ────────────────────────────────────────────
  // Dude, Where's My Car?. One black cube, four glowing plates, a dial, and a
  // question mark where a value should be — which is the entire design brief
  // for a device whose mystery is exceeded only by its power. The plates sit
  // PROUD of the faces rather than flush, because a flush one renders as a
  // texture and a proud one renders as a light behind glass.
  {
    type: 'continuum-transfunctioner',
    label: 'Continuum Transfunctioner',
    description: 'Black cube with four lit plates — transfunctions, apparently',
    geometry: {
      shapes: [
        { type: 'box', position: [0, 0, 0], scale: [0.34, 0.34, 0.34], color: '#111318', finish: 'lacquer' },
        { type: 'box', position: [0, 0, 0.18], scale: [0.22, 0.22, 0.02], color: '#7ef9a0', opacity: 0.92, finish: 'glass' },
        { type: 'box', position: [0, 0, -0.18], scale: [0.22, 0.22, 0.02], color: '#7ef9a0', opacity: 0.92, finish: 'glass' },
        { type: 'box', position: [0.18, 0, 0], scale: [0.02, 0.22, 0.22], color: '#7ef9a0', opacity: 0.92, finish: 'glass' },
        { type: 'box', position: [-0.18, 0, 0], scale: [0.02, 0.22, 0.22], color: '#7ef9a0', opacity: 0.92, finish: 'glass' },
        { type: 'cylinder', position: [0, 0.19, 0], scale: [0.06, 0.05, 0.06], color: '#94a3b8', finish: 'metal' },
        { type: 'sphere', position: [0, 0.23, 0], scale: [0.03, 0.03, 0.03], color: '#7ef9a0', finish: 'glass' },
      ],
      leads: [
        { position: [-0.24, 0, 0], length: 0.3, radius: 0.025, color: '#C0C0C0' },
        { position: [0.24, 0, 0], length: 0.3, radius: 0.025, color: '#C0C0C0' },
      ],
    },
  },

  // ─── Warp Drive ───────────────────────────────────────────────────────────
  // A hull between two nacelles: bussard collectors at the front (warm, taking
  // in the hydrogen), warp field grilles along the inside of each nacelle (the
  // blue that everyone recognises as "warp"), and the deflector on the nose.
  // Sized against the transformer rather than against a starship — it has to
  // sit in a branch between the rails like everything else here.
  {
    type: 'warp-drive',
    label: 'Warp Drive',
    description: 'Nacelle pair on a hull — warp field grilles lit',
    geometry: {
      shapes: [
        { type: 'cylinder', position: [0, 0, 0], rotation: [0, 0, Math.PI / 2], scale: [0.1, 0.5, 0.1], color: '#b8c2cf', finish: 'metal' },
        { type: 'sphere', position: [0.32, 0, 0], scale: [0.1, 0.1, 0.1], color: '#8ff6ff', opacity: 0.85, finish: 'glass' },
        { type: 'cylinder', position: [0, 0.2, -0.02], rotation: [0, 0, Math.PI / 2], scale: [0.06, 0.34, 0.06], color: '#9aa6b4', finish: 'metal' },
        { type: 'cylinder', position: [0, -0.2, -0.02], rotation: [0, 0, Math.PI / 2], scale: [0.06, 0.34, 0.06], color: '#9aa6b4', finish: 'metal' },
        { type: 'sphere', position: [0.2, 0.2, -0.02], scale: [0.07, 0.07, 0.07], color: '#ff8a3d', opacity: 0.9, finish: 'glass' },
        { type: 'sphere', position: [0.2, -0.2, -0.02], scale: [0.07, 0.07, 0.07], color: '#ff8a3d', opacity: 0.9, finish: 'glass' },
        { type: 'box', position: [-0.06, 0.2, -0.02], scale: [0.26, 0.05, 0.1], color: '#8ff6ff', opacity: 0.9, finish: 'glass' },
        { type: 'box', position: [-0.06, -0.2, -0.02], scale: [0.26, 0.05, 0.1], color: '#8ff6ff', opacity: 0.9, finish: 'glass' },
        { type: 'cone', position: [-0.3, 0, 0], rotation: [0, 0, Math.PI / 2], scale: [0.1, 0.12, 0.1], color: '#cbd5e1', finish: 'metal' },
      ],
      leads: [
        { position: [-0.36, 0, 0], length: 0.28, radius: 0.025, color: '#C0C0C0' },
        { position: [0.38, 0, 0], length: 0.28, radius: 0.025, color: '#C0C0C0' },
      ],
    },
  },

  // ─── Dilithium Crystal ────────────────────────────────────────────────────
  // A bipyramid in a machined collar — two cones tip to tip, because that IS
  // the shape of a faceted crystal and a sphere would read as a marble. Pink
  // glass rather than metal: the one thing everyone knows about dilithium is
  // that it is translucent and that you can see the light through it.
  {
    type: 'dilithium-crystal',
    label: 'Dilithium Crystal',
    description: 'Faceted crystal in a machined collar',
    geometry: {
      shapes: [
        { type: 'cone', position: [0, 0.16, 0], scale: [0.14, 0.34, 0.14], color: '#ff9de0', opacity: 0.72, finish: 'glass' },
        { type: 'cone', position: [0, -0.16, 0], rotation: [Math.PI, 0, 0], scale: [0.14, 0.34, 0.14], color: '#ff9de0', opacity: 0.72, finish: 'glass' },
        { type: 'cylinder', position: [0, -0.34, 0], scale: [0.11, 0.08, 0.11], color: '#334155', finish: 'paintedMetal' },
        { type: 'cylinder', position: [0, 0.34, 0], scale: [0.11, 0.08, 0.11], color: '#334155', finish: 'paintedMetal' },
        { type: 'torus', position: [0, 0, 0], scale: [0.15, 0.15, 0.15], color: '#94a3b8', finish: 'metal' },
      ],
      leads: [
        { position: [0, -0.42, 0], length: 0.3, radius: 0.025, color: '#C0C0C0' },
      ],
    },
  },

  // ─── Nova Core ────────────────────────────────────────────────────────────
  // An original: a pocket star in gyroscope rings. Matches js/novelty-parts.js.
  {
    type: 'nova-core',
    label: 'Nova Core',
    description: 'Small glowing star held inside three gyroscope rings',
    geometry: {
      shapes: [
        { type: 'sphere', position: [0, 0, 0], scale: [0.15, 0.15, 0.15], color: '#ff9a2e', finish: 'glass' },
        { type: 'torus', position: [0, 0, 0], rotation: [1.15, 0.5, 0], scale: [0.22, 0.22, 0.22], color: '#6a4fc9', finish: 'metal' },
        { type: 'torus', position: [0, 0, 0], rotation: [0.35, -0.7, 0], scale: [0.28, 0.28, 0.28], color: '#d9a441', finish: 'metal' },
        { type: 'torus', position: [0, 0, 0], scale: [0.34, 0.34, 0.34], color: '#6a4fc9', finish: 'metal' },
        { type: 'cylinder', position: [0, -0.38, 0], scale: [0.12, 0.07, 0.12], color: '#d9a441', finish: 'metal' },
      ],
      leads: [
        { position: [-0.46, 0, 0], length: 0.28, radius: 0.025, color: '#C0C0C0' },
        { position: [0.46, 0, 0], length: 0.28, radius: 0.025, color: '#C0C0C0' },
      ],
    },
  },
];

export function getComponent3D(type: string): Component3DGeometry | undefined {
  return COMPONENT_3D_LIBRARY.find(comp => comp.type === type);
}

/**
 * Return a component geometry definition with internalLayers merged in from
 * the composition data.  Use this instead of getComponent3D() when rendering
 * a cutaway or exploded view.
 */
export async function getComponent3DWithInternals(type: string): Promise<Component3DGeometry | undefined> {
  const base = getComponent3D(type);
  if (!base) return undefined;

  // Lazily import composition data so the 3D library itself stays lightweight
  try {
    const { getComponentComposition } = await import('../../data/componentCompositions');
    const comp = getComponentComposition(type);
    if (!comp || !comp.internalLayers || comp.internalLayers.length === 0) return base;
    return {
      ...base,
      geometry: {
        ...base.geometry,
        internalLayers: comp.internalLayers,
      },
    };
  } catch {
    return base;
  }
}
