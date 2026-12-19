// Golden Hour Flight — mission definitions, palettes and tuning constants.
// All art, names and layout are original; everything is drawn with canvas paths.

export const WORLD = {
  runwayHalfWidth: 23,          // metres
  runwayHalfLength: 460,        // runway 36/18, threshold to threshold
  fieldElevation: 12,           // metres above sea level
  ringRadius: 26,              // target-ring radius, metres
  stallSpeed: 21,               // m/s, below this the wing lets go
  rotateSpeed: 30,              // m/s, enough lift to leave the ground
  maxSpeed: 92,                 // m/s at full throttle, level
  ceiling: 1600,                // soft ceiling, metres
};

export const TIMES = {
  dawn: {
    skyTop: '#2e4a7a', skyMid: '#7d9cc4', skyLow: '#f6c177', horizon: '#ffd9a0',
    sun: '#fff3c4', sunGlow: 'rgba(255,190,90,0.55)', sunAzimuth: 0.55, sunHeight: 0.16,
    fog: 'rgba(246,193,119,', cloud: 'rgba(255,238,220,0.85)', cloudShade: 'rgba(214,150,130,0.45)',
    sea: '#2e6f8e', seaDeep: '#1d4e68', light: 0.92, ambient: '#ffe3b8',
  },
  noon: {
    skyTop: '#1f6fd0', skyMid: '#5aa7e8', skyLow: '#bfe3f7', horizon: '#e8f6fd',
    sun: '#ffffff', sunGlow: 'rgba(255,255,220,0.45)', sunAzimuth: -0.4, sunHeight: 0.62,
    fog: 'rgba(191,227,247,', cloud: 'rgba(255,255,255,0.92)', cloudShade: 'rgba(170,200,225,0.5)',
    sea: '#1b7fa8', seaDeep: '#0f5d84', light: 1.0, ambient: '#ffffff',
  },
  dusk: {
    skyTop: '#2b2a5e', skyMid: '#7a4a7e', skyLow: '#e2703a', horizon: '#ffb347',
    sun: '#ffd27a', sunGlow: 'rgba(255,130,50,0.6)', sunAzimuth: -0.85, sunHeight: 0.07,
    fog: 'rgba(226,112,58,', cloud: 'rgba(255,190,160,0.8)', cloudShade: 'rgba(120,70,110,0.5)',
    sea: '#3a5a86', seaDeep: '#273d63', light: 0.8, ambient: '#ffc9a0',
  },
};

// Rings are [x, y, z] in metres (x east, y up, z north). The runway sits at
// x=0 running north; the coast and the sea are to the west (negative x).
export const MISSIONS = [
  {
    id: 'circuit',
    name: 'Golden Circuit',
    time: 'dawn',
    brief: 'Take off into the sunrise, thread 8 rings over the coast, then land back on runway 36.',
    wind: { from: 300, knots: 6, gust: 2 },
    start: { x: 0, y: WORLD.fieldElevation, z: -380, heading: 0, speed: 0, throttle: 0, gear: true, airborne: false },
    rings: [
      [0, 130, 700], [-420, 190, 1250], [-950, 240, 900], [-1150, 210, 150],
      [-900, 260, -650], [-250, 300, -1150], [450, 240, -900], [350, 150, -250],
    ],
    par: 240,
  },
  {
    id: 'coastal',
    name: 'Coastal Run',
    time: 'noon',
    brief: 'Already airborne over the bay. Skim 10 low rings along the shoreline in a crosswind, then land.',
    wind: { from: 250, knots: 14, gust: 6 },
    start: { x: -1500, y: 220, z: -1500, heading: 0.25, speed: 55, throttle: 0.72, gear: false, airborne: true },
    rings: [
      [-1250, 150, -950], [-1050, 110, -450], [-1250, 90, 50], [-1000, 130, 550],
      [-1200, 170, 1050], [-700, 220, 1450], [-150, 260, 1600], [400, 230, 1250],
      [550, 180, 650], [300, 140, 150],
    ],
    par: 210,
  },
  {
    id: 'dusk',
    name: 'Dusk Approach',
    time: 'dusk',
    brief: 'The light is going. Fly the 4 approach rings, drop the gear, and grease it onto runway 36.',
    wind: { from: 320, knots: 9, gust: 4 },
    start: { x: 250, y: 330, z: -2400, heading: -0.1, speed: 48, throttle: 0.5, gear: false, airborne: true },
    rings: [
      [120, 260, -1750], [40, 190, -1250], [0, 130, -800], [0, 80, -430],
    ],
    par: 150,
  },
];

export const GRADE_BANDS = [
  { grade: 'S', min: 92, label: 'Silk. The tower applauds.' },
  { grade: 'A', min: 80, label: 'A landing to frame.' },
  { grade: 'B', min: 64, label: 'Firm, honest, home.' },
  { grade: 'C', min: 45, label: 'Down safely. The gear felt that.' },
  { grade: 'D', min: 0, label: 'Any landing you walk away from…' },
];
