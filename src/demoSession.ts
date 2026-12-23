import type {ParsedSession, SampleRow, SessionMeta} from './types';

/**
 * Synthetic fleet driving on-street around Gulshan-e-Iqbal Block 7 / NED.
 * Waypoints follow Shabbir Ahmed Usmani Rd → Abul Hasan Isphahani Rd →
 * KU Circular Rd → NED Circular Rd and back (OSM-aligned, not a diagonal
 * through the blocks). Same JSONL schema as the app.
 */
const SESSION_START_MS = 1734920400000;
const SAMPLE_INTERVAL_MS = 1000;
const TOTAL_SAMPLES = 168;
export const DEMO_FLEET_SIZE = 18;

/** Street-centerline loop (lat, lon). Keep points dense so segments stay on road. */
const KARACHI_GULSHAN_B7_WAYPOINTS: [number, number][] = [
  // Shabbir Ahmed Usmani Rd / Block 7 streets, heading east
  [24.93133, 67.0947],
  [24.9312, 67.09482],
  [24.93156, 67.09528],
  [24.93084, 67.09595],
  [24.93047, 67.09629],
  [24.92963, 67.09707],
  [24.92912, 67.09752],
  [24.92949, 67.09793],
  [24.92978, 67.09828],
  [24.93022, 67.09882],
  [24.9309, 67.09973],
  [24.93135, 67.10032],
  [24.93167, 67.10074],
  [24.93202, 67.10119],
  [24.9324, 67.10169],
  // Abul Hasan Isphahani Rd, northeast
  [24.93311, 67.10259],
  [24.93354, 67.10315],
  [24.93411, 67.10389],
  [24.93464, 67.10461],
  [24.93508, 67.10521],
  [24.93505, 67.10637],
  [24.93545, 67.10715],
  [24.93569, 67.10776],
  // KU Circular Rd, east toward NED
  [24.93638, 67.10948],
  [24.93695, 67.11021],
  [24.93738, 67.11074],
  [24.93798, 67.11166],
  [24.93818, 67.11196],
  [24.93916, 67.11346],
  // NED Circular Rd around campus
  [24.93873, 67.11414],
  [24.93834, 67.11433],
  [24.93784, 67.11434],
  [24.93749, 67.11445],
  [24.93704, 67.11502],
  [24.93658, 67.11539],
  [24.93604, 67.1154],
  [24.9355, 67.11568],
  [24.93522, 67.11608],
  [24.93482, 67.11639],
  [24.93431, 67.11673],
  // University Rd south of NED, then back to Isphahani
  [24.9335, 67.1174],
  [24.93229, 67.11884],
  [24.9312, 67.11845],
  [24.93039, 67.11756],
  [24.93002, 67.1166],
  [24.92934, 67.11505],
  [24.9286, 67.11384],
  [24.92807, 67.11262],
  [24.93007, 67.11275],
  [24.93119, 67.11198],
  [24.93175, 67.11161],
  [24.93254, 67.11105],
  [24.933, 67.11072],
  [24.93348, 67.1104],
  [24.93392, 67.11009],
  [24.93273, 67.10797],
  [24.93339, 67.10619],
  [24.93408, 67.10579],
  [24.93438, 67.10564],
  [24.93382, 67.10494],
  [24.93322, 67.10414],
  [24.93261, 67.10336],
  [24.93201, 67.10257],
  [24.9313, 67.10186],
  [24.93093, 67.10136],
  [24.93063, 67.10095],
  [24.93028, 67.10049],
  // Usmani Rd west, back to start
  [24.92971, 67.09837],
  [24.92904, 67.09761],
  [24.92963, 67.09707],
  [24.93047, 67.09629],
  [24.93084, 67.09595],
  [24.93156, 67.09528],
  [24.9312, 67.09482],
  [24.93133, 67.0947],
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function haversineM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const r = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(Math.min(1, a)));
}

function offsetPerpendicular(
  lat: number,
  lon: number,
  lat2: number,
  lon2: number,
  meters: number,
): [number, number] {
  const dLat = ((lat2 - lat) * Math.PI) / 180;
  const dLon = ((lon2 - lon) * Math.PI) / 180;
  const heading = Math.atan2(dLon, dLat) + Math.PI / 2;
  const latM = 111_320;
  const lonM = 111_320 * Math.cos((lat * Math.PI) / 180);
  return [
    lat + (Math.cos(heading) * meters) / latM,
    lon + (Math.sin(heading) * meters) / lonM,
  ];
}

/** Sample along the polyline by distance so the trace stays on the street. */
function interpolateWaypoints(
  waypoints: [number, number][],
  count: number,
  user: number,
): [number, number][] {
  const segLen: number[] = [0];
  for (let i = 1; i < waypoints.length; i++) {
    const [a, b] = [waypoints[i - 1], waypoints[i]];
    segLen.push(
      segLen[i - 1] + haversineM(a[0], a[1], b[0], b[1]),
    );
  }
  const total = segLen[segLen.length - 1] || 1;
  const laneM = (hash(user + 3) - 0.5) * 3.2;
  const out: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const dist = (i / (count - 1)) * total;
    let seg = 0;
    while (seg < segLen.length - 2 && segLen[seg + 1] < dist) {
      seg++;
    }
    const span = Math.max(1e-6, segLen[seg + 1] - segLen[seg]);
    const t = (dist - segLen[seg]) / span;
    const [lat0, lon0] = waypoints[seg];
    const [lat1, lon1] = waypoints[seg + 1];
    const lat = lerp(lat0, lat1, t);
    const lon = lerp(lon0, lon1, t);
    const wobble = laneM + Math.sin(i * 0.19 + user) * 0.6;
    out.push(offsetPerpendicular(lat, lon, lat1, lon1, wobble));
  }
  return out;
}

function speedProfile(index: number, total: number): number {
  const t = index / total;
  const rush = Math.sin(t * Math.PI * 4) * 4;
  const base = 7 + Math.sin(t * Math.PI) * 7;
  return Math.max(1.2, base + rush + (index < 8 ? index * 1.1 : 0));
}

function inRange(i: number, a: number, b: number): boolean {
  return i >= a && i <= b;
}

function plantMotion(
  i: number,
  user: number,
  hit: {potholeA: boolean; potholeB: boolean; swerve: boolean},
): {
  speedMul: number;
  speedAbs?: number;
  acc: [number, number, number];
  gyro: [number, number, number];
} {
  const phase = i * 0.11 + user * 0.05;
  let ax = 0.05 + Math.sin(phase) * 0.2;
  let ay = -0.03 + Math.cos(phase * 1.3) * 0.15;
  let az = 9.78 + Math.sin(phase * 0.5) * 0.04;
  let gx = 0.002 + Math.sin(phase * 2) * 0.02;
  let gy = 0.003 + Math.cos(phase) * 0.015;
  let gz = -0.001 + Math.sin(phase * 0.7) * 0.01;
  let speedMul = 1;
  let speedAbs: number | undefined;

  // Isolated potholes (University Rd / Rashid Minhas corridor)
  if (hit.potholeA && i === 31) {
    ax += 1.9;
    ay -= 0.7;
    az += 7.4;
  }
  if (hit.potholeB && i === 52) {
    ax -= 1.4;
    ay += 0.9;
    az += 6.2;
  }

  // Sudden dodge
  if (hit.swerve && i === 42) {
    gz += 0.72;
    gx += 0.18;
    ax += 1.1;
  }

  // Traffic crawl — Shabbirabad / Block 7 inner loop
  if (inRange(i, 66, 81)) {
    speedAbs = 0.7 + hash(user + i) * 0.9;
    ax += Math.sin(i) * 0.15;
  }

  // Construction / blockage: crawl + continuous roughness
  if (inRange(i, 92, 114)) {
    speedAbs = 0.45 + hash(i * 3 + user) * 0.7;
    ax += 0.7 + Math.sin(i * 1.7) * 0.9;
    ay += -0.4 + Math.cos(i * 1.3) * 0.7;
    az += 1.15 + Math.sin(i * 2.1) * 0.85;
    gx += Math.sin(i) * 0.08;
  }

  // Broken / patched asphalt
  if (inRange(i, 134, 146) && !inRange(i, 92, 114)) {
    ax += 0.55 + Math.sin(i * 2.4) * 0.5;
    ay += 0.35 * Math.cos(i * 1.9);
    az += 1.05 + Math.sin(i * 3.1) * 0.45;
  }

  return {speedMul, speedAbs, acc: [ax, ay, az], gyro: [gx, gy, gz]};
}

function buildUserSession(user: number): ParsedSession {
  const coords = interpolateWaypoints(
    KARACHI_GULSHAN_B7_WAYPOINTS,
    TOTAL_SAMPLES,
    user,
  );
  const hit = {
    potholeA: hash(user + 1) > 0.12,
    potholeB: hash(user + 4) > 0.18,
    swerve: hash(user + 9) > 0.45,
  };
  const offsetMs = user * 47_000;
  const samples: SampleRow[] = [];

  let prevSpeed = speedProfile(0, TOTAL_SAMPLES);
  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const [latitude, longitude] = coords[i];
    const planted = plantMotion(i, user, hit);
    let speed =
      planted.speedAbs ?? speedProfile(i, TOTAL_SAMPLES) * planted.speedMul;
    if (i === 124 && hash(user + 20) > 0.2) {
      speed = Math.max(0.4, prevSpeed - 4.2);
    }
    prevSpeed = speed;
    const altitude = 28 + Math.sin(i * 0.08) * 2.5 + i * 0.015;
    const magPhase = i * 0.11;
    samples.push({
      timeMs: SESSION_START_MS + offsetMs + i * SAMPLE_INTERVAL_MS,
      latitude,
      longitude,
      altitude,
      speed,
      sensors: {
        accelerometer: planted.acc,
        gyroscope: planted.gyro,
        magnetometer: [
          24.5 + Math.sin(magPhase * 0.3) * 0.8,
          -2.1 + Math.cos(magPhase * 0.4) * 0.5,
          41.2 + Math.sin(magPhase * 0.2) * 0.6,
        ],
      },
    });
  }

  const meta: SessionMeta = {
    sessionId: `demo-karachi-gulshan-b7-u${user + 1}`,
    startedAtMs: SESSION_START_MS + offsetMs,
    endedAtMs:
      SESSION_START_MS + offsetMs + (TOTAL_SAMPLES - 1) * SAMPLE_INTERVAL_MS,
    fileName:
      user === 0
        ? 'demo-karachi-gulshan-block7.jsonl'
        : `demo-fleet-phone-${user + 1}.jsonl`,
  };
  return {meta, samples};
}

export function getDemoFleet(): ParsedSession[] {
  const fleet: ParsedSession[] = [];
  for (let u = 0; u < DEMO_FLEET_SIZE; u++) {
    fleet.push(buildUserSession(u));
  }
  return fleet;
}

export function getDemoSession(): ParsedSession {
  return getDemoFleet()[0];
}

export const DEMO_LOCATION_LABEL = 'Karachi · Gulshan-e-Iqbal Block 7';
