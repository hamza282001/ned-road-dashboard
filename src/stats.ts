import type {ParsedSession, SessionStats} from './types';

const R = 6371;

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function computeStats(session: ParsedSession): SessionStats {
  const {samples, meta} = session;
  const gps = samples.filter(
    s =>
      typeof s.latitude === 'number' &&
      typeof s.longitude === 'number' &&
      !Number.isNaN(s.latitude) &&
      !Number.isNaN(s.longitude),
  );

  const sensorSet = new Set<string>();
  for (const s of samples) {
    Object.keys(s.sensors).forEach(k => sensorSet.add(k));
  }

  let distanceKm = 0;
  for (let i = 1; i < gps.length; i++) {
    distanceKm += haversineKm(
      gps[i - 1].latitude!,
      gps[i - 1].longitude!,
      gps[i].latitude!,
      gps[i].longitude!,
    );
  }

  const times = samples.map(s => s.timeMs);
  const minT = times.length ? Math.min(...times) : 0;
  const maxT = times.length ? Math.max(...times) : 0;
  const durationMs =
    meta.endedAtMs && meta.startedAtMs
      ? meta.endedAtMs - meta.startedAtMs
      : maxT - minT;

  let maxSpeedMps = 0;
  for (const s of samples) {
    if (typeof s.speed === 'number' && s.speed > maxSpeedMps) {
      maxSpeedMps = s.speed;
    }
  }

  return {
    pointCount: samples.length,
    gpsPointCount: gps.length,
    durationMs: Math.max(0, durationMs),
    distanceKm,
    maxSpeedMps,
    sensorKeys: [...sensorSet].sort(),
  };
}

export function formatDuration(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}h ${m}m ${s}s`;
  }
  if (m > 0) {
    return `${m}m ${s}s`;
  }
  return `${s}s`;
}

export function formatTime(ms: number): string {
  return new Date(ms).toLocaleString();
}