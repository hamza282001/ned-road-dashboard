import type {ParsedSession, SampleRow, SessionMeta} from './types';

/**
 * Synthetic export: ~12 km drive through Gulshan-e-Iqbal Block 7, Karachi.
 * Same schema as mobile JSONL (one timeMs row with GPS + sensors).
 */
const SESSION_START_MS = 1734920400000;
const SAMPLE_INTERVAL_MS = 1000;
const TOTAL_SAMPLES = 168;

/** Major waypoints — Block 7, Gulshan-e-Iqbal (approx.) */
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
  [24.9334, 67.1140],
  [24.9325, 67.1128],
  [24.9318, 67.1115],
  [24.9312, 67.1100],
  [24.9308, 67.1085],
  [24.9305, 67.1068],
  [24.9304, 67.1050],
  [24.9306, 67.1032],
  [24.9310, 67.1015],
  [24.9315, 67.0998],
  [24.9320, 67.0982],
  [24.9325, 67.0966],
  [24.93185, 67.0942],
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateWaypoints(
  waypoints: [number, number][],
  count: number,
): [number, number][] {
  if (waypoints.length < 2 || count < 2) {
    return waypoints;
  }
  const segments = waypoints.length - 1;
  const out: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const pos = t * segments;
    const seg = Math.min(Math.floor(pos), segments - 1);
    const local = pos - seg;
    const [lat0, lon0] = waypoints[seg];
    const [lat1, lon1] = waypoints[seg + 1];
    const wobble =
      Math.sin(i * 0.31) * 0.00012 + Math.cos(i * 0.17) * 0.00008;
    out.push([
      lerp(lat0, lat1, local) + wobble,
      lerp(lon0, lon1, local) - wobble * 0.7,
    ]);
  }
  return out;
}

function speedProfile(index: number, total: number): number {
  const t = index / total;
  const rush = Math.sin(t * Math.PI * 4) * 4;
  const base = 6 + Math.sin(t * Math.PI) * 8;
  return Math.max(0, base + rush + (index < 8 ? index * 1.2 : 0));
}

function buildSamples(): SampleRow[] {
  const coords = interpolateWaypoints(
    KARACHI_GULSHAN_B7_WAYPOINTS,
    TOTAL_SAMPLES,
  );
  const samples: SampleRow[] = [];

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const [latitude, longitude] = coords[i];
    const timeMs = SESSION_START_MS + i * SAMPLE_INTERVAL_MS;
    const speed = speedProfile(i, TOTAL_SAMPLES);
    const altitude = 28 + Math.sin(i * 0.08) * 2.5 + i * 0.015;
    const phase = i * 0.11;

    samples.push({
      timeMs,
      latitude,
      longitude,
      altitude,
      speed,
      sensors: {
        accelerometer: [
          0.05 + Math.sin(phase) * 0.2,
          -0.03 + Math.cos(phase * 1.3) * 0.15,
          9.78 + Math.sin(phase * 0.5) * 0.04,
        ],
        gyroscope: [
          0.002 + Math.sin(phase * 2) * 0.02,
          0.003 + Math.cos(phase) * 0.015,
          -0.001 + Math.sin(phase * 0.7) * 0.01,
        ],
        magnetometer: [
          24.5 + Math.sin(phase * 0.3) * 0.8,
          -2.1 + Math.cos(phase * 0.4) * 0.5,
          41.2 + Math.sin(phase * 0.2) * 0.6,
        ],
      },
    });
  }

  return samples;
}

export function getDemoSession(): ParsedSession {
  const samples = buildSamples();
  const meta: SessionMeta = {
    sessionId: 'demo-karachi-gulshan-b7',
    startedAtMs: SESSION_START_MS,
    endedAtMs: SESSION_START_MS + (TOTAL_SAMPLES - 1) * SAMPLE_INTERVAL_MS,
    fileName: 'demo-karachi-gulshan-block7.jsonl',
  };
  return {meta, samples};
}

export const DEMO_LOCATION_LABEL = 'Karachi · Gulshan-e-Iqbal Block 7';