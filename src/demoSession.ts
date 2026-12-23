import type {ParsedSession, SampleRow, SessionMeta} from './types';

/**
 * Synthetic fleet: phones driving Gulshan-e-Iqbal Block 7, Karachi.
 * Same JSONL schema as the app. Events are planted in IMU + GPS so the
 * detector (not this file) is what flags potholes / traffic / works.
 */
const SESSION_START_MS = 1734920400000;
const SAMPLE_INTERVAL_MS = 1000;
const TOTAL_SAMPLES = 168;
export const DEMO_FLEET_SIZE = 18;

const KARACHI_GULSHAN_B7_WAYPOINTS: [number, number][] = [
  [24.93185, 67.0942],
  [24.9324, 67.0958],
  [24.9331, 67.0972],
  [24.93385, 67.0988],
  [24.9346, 67.1002],
  [24.93535, 67.1015],
  [24.9361, 67.1028],
  [24.93675, 67.1041],
  [24.9372, 67.1055],
  [24.93755, 67.107],
  [24.9378, 67.1084],
  [24.93795, 67.1098],
  [24.9377, 67.1112],
  [24.9372, 67.1125],
  [24.9365, 67.1136],
  [24.9356, 67.1142],
  [24.9345, 67.1145],
  [24.9334, 67.114],
  [24.9325, 67.1128],
  [24.9318, 67.1115],
  [24.9312, 67.11],
  [24.9308, 67.1085],
  [24.9305, 67.1068],
  [24.9304, 67.105],
  [24.9306, 67.1032],
  [24.931, 67.1015],
  [24.9315, 67.0998],
  [24.932, 67.0982],
  [24.9325, 67.0966],
  [24.93185, 67.0942],
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function interpolateWaypoints(
  waypoints: [number, number][],
  count: number,
  user: number,
): [number, number][] {
  const segments = waypoints.length - 1;
  const out: [number, number][] = [];
  const jitter = 0.00005 + user * 0.000002;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const pos = t * segments;
    const seg = Math.min(Math.floor(pos), segments - 1);
    const local = pos - seg;
    const [lat0, lon0] = waypoints[seg];
    const [lat1, lon1] = waypoints[seg + 1];
    const wobble =
      Math.sin(i * 0.31 + user) * 0.0001 + Math.cos(i * 0.17) * 0.00007;
    out.push([
      lerp(lat0, lat1, local) + wobble + (hash(user * 17 + i) - 0.5) * jitter,
      lerp(lon0, lon1, local) -
        wobble * 0.7 +
        (hash(user * 31 + i) - 0.5) * jitter,
    ]);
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
