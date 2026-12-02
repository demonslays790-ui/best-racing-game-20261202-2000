// Coral Coast Circuit: every tunable number for EMBER APEX, the sunset-coast
// top-down circuit racer. One place for sizes, speeds and race rules so the
// physics, the AI and the renderer all agree.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 6;
export const BEST_KEY = 'ember-apex-best-lap-v1';

// World: the circuit lives in a 3400 x 2400 yard. The camera follows the
// player; the minimap shows the whole loop.
export const WORLD = { width: 3400, height: 2400 };

// The circuit's centreline, clockwise, as control points for a closed
// Catmull-Rom spline. Bottom straight runs along the coast (the sea sits
// below it); the right end is a hairpin, the top is a fast sweeper, the
// left side is an S-bend. Start/finish is on the bottom straight.
export const TRACK_POINTS = [
  [196, 1827], [998, 1834], [1824, 1791], [2532, 1726], [3063, 1478],
  [3181, 1046], [2886, 668], [2355, 473], [1706, 376], [1057, 430],
  [526, 614], [208, 938], [149, 1316], [172, 1596],
];
export const TRACK_HALF_WIDTH = 100;
export const TRACK_SAMPLES = 1400;

// Checkpoints: 12 gates around the loop, in order. A lap only counts after
// every gate has been passed, so cutting a corner cannot skip the lap.
export const CHECKPOINT_COUNT = 12;

// Boost pads sit on the track at these fractions of a lap.
export const BOOST_SPOTS = [0.22, 0.58, 0.86];
export const BOOST_LENGTH = 150;
export const BOOST_TIME = 1.2;

// Car physics (pixels, seconds). Top speed reads about 166 km/h on the HUD,
// 205 km/h on a boost pad.
export const CAR = {
  length: 46,
  width: 24,
  accel: 560,
  brake: 980,
  reverseMax: 190,
  maxSpeed: 520,
  boostMaxSpeed: 640,
  boostAccel: 900,
  turnRate: 2.55,
  grip: 8.5,
  driftGrip: 1.6,
  drag: 0.35,
  offTrackDrag: 2.6,
  offTrackMaxSpeed: 300,
};

// The six cars: the player is Ember 7; rivals get their own colour, number
// and name so the minimap and the results table tell them apart.
export const RACERS = [
  { name: 'YOU', number: 7, color: '#ff5a1f', dark: '#c73a08', skill: 1.0 },
  { name: 'MARLOWE', number: 12, color: '#19c2b8', dark: '#0d7d78', skill: 0.985 },
  { name: 'OKAFOR', number: 23, color: '#ffc93c', dark: '#c78f00', skill: 0.97 },
  { name: 'VOSS', number: 44, color: '#8b5cf6', dark: '#5b2ec2', skill: 0.955 },
  { name: 'TANAKA', number: 31, color: '#7ee081', dark: '#3f9e46', skill: 0.94 },
  { name: 'RUIZ', number: 88, color: '#ff5da2', dark: '#c22d6e', skill: 0.925 },
];

// HUD / camera.
export const CAMERA = { zoom: 0.92, lookAhead: 70 };
export const KMH_PER_PX = 0.32;
