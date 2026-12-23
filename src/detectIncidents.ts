import type {
  DetectionResult,
  IncidentKind,
  IncidentSeverity,
  ParsedSession,
  RoadIncident,
  SampleRow,
  SlowSegment,
} from './types';

const G = 9.80665;
const POTHOLE_VERT = 2.6;
const ROUGH_MEAN_VERT = 0.95;
const ROUGH_WINDOW = 6;
const BRAKE_DROP_MPS = 3.4;
const SLOW_MPS = 2.5;
const SLOW_MIN_SAMPLES = 8;
const SLOW_GAP_TOLERANCE = 2;
const SWERVE_GYRO = 0.42;
const CLUSTER_M: Record<IncidentKind, number> = {
  pothole: 45,
  swerve: 45,
  harsh_brake: 90,
  rough_surface: 200,
  congestion: 200,
  possible_work_zone: 220,
};
const CLUSTER_SEGMENT_M = 180;

export const INCIDENT_META: Record<
  IncidentKind,
  {label: string; short: string; color: string; letter: string}
> = {
  pothole: {label: 'Pothole', short: 'Pothole', color: '#f43f5e', letter: 'P'},
  rough_surface: {
    label: 'Rough surface',
    short: 'Rough',
    color: '#eab308',
    letter: 'R',
  },
  harsh_brake: {
    label: 'Harsh braking',
    short: 'Brake',
    color: '#a855f7',
    letter: 'B',
  },
  congestion: {
    label: 'Traffic disturbance',
    short: 'Traffic',
    color: '#f97316',
    letter: 'T',
  },
  possible_work_zone: {
    label: 'Likely construction / blockage',
    short: 'Works',
    color: '#ef4444',
    letter: 'W',
  },
  swerve: {label: 'Sudden swerve', short: 'Swerve', color: '#06b6d4', letter: 'S'},
};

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
  return 2 * r * Math.asin(Math.sqrt(a));
}

function hasGps(s: SampleRow): boolean {
  return (
    typeof s.latitude === 'number' &&
    typeof s.longitude === 'number' &&
    Math.abs(s.latitude) <= 90 &&
    Math.abs(s.longitude) <= 180
  );
}

/** `*_window` = [min, max, mean, std, count] of vector magnitude over the interval. */
function windowOf(s: SampleRow, key: string): number[] | null {
  const w = s.sensors[key];
  return w && w.length >= 5 && w[4] > 0 ? w : null;
}

/**
 * Peak jolt in the interval, orientation-independent: largest |‖a‖ − g|.
 * Older exports only have one instantaneous reading per row, which usually misses impacts.
 */
function vertDev(s: SampleRow): number | null {
  const w = windowOf(s, 'accelerometer_window');
  if (w) {
    return Math.max(Math.abs(w[1] - G), Math.abs(G - w[0]));
  }
  const a = s.sensors.accelerometer;
  if (!a || a.length < 3) {
    return null;
  }
  return Math.abs(Math.hypot(a[0], a[1], a[2]) - G);
}

/** Sustained vibration: spread of ‖a‖ within the interval when available. */
function roughness(s: SampleRow): number | null {
  const w = windowOf(s, 'accelerometer_window');
  return w ? w[3] : vertDev(s);
}

function gyroMag(s: SampleRow): number | null {
  const w = windowOf(s, 'gyroscope_window');
  if (w) {
    return w[1];
  }
  const g = s.sensors.gyroscope;
  if (!g || g.length < 3) {
    return null;
  }
  return Math.hypot(g[0], g[1], g[2]);
}

function speedOf(s: SampleRow): number | null {
  return typeof s.speed === 'number' && Number.isFinite(s.speed) ? s.speed : null;
}

function severityFrom(
  kind: IncidentKind,
  reports: number,
  peak: number,
): IncidentSeverity {
  if (kind === 'possible_work_zone' || (kind === 'pothole' && peak >= 5)) {
    return reports >= 4 || peak >= 6 ? 'high' : 'medium';
  }
  if (kind === 'congestion') {
    return reports >= 6 ? 'high' : reports >= 3 ? 'medium' : 'low';
  }
  if (reports >= 8 || peak >= 6) {
    return 'high';
  }
  if (reports >= 3 || peak >= 3.5) {
    return 'medium';
  }
  return 'low';
}

function detailFor(inc: Omit<RoadIncident, 'detail' | 'title'>): {
  title: string;
  detail: string;
} {
  const meta = INCIDENT_META[inc.kind];
  const reports =
    inc.reportCount > 1 ? `${inc.reportCount} phones` : '1 phone';
  switch (inc.kind) {
    case 'pothole':
      return {
        title: 'Pothole',
        detail: `Sharp vertical jolt (${inc.evidence.vertAccelMps2?.toFixed(1)} m/s² above gravity) while moving. Clustered from ${reports}.`,
      };
    case 'rough_surface':
      return {
        title: 'Rough / broken surface',
        detail: `Sustained vibration along this stretch (mean ${inc.evidence.vertAccelMps2?.toFixed(1)} m/s²). ${reports}.`,
      };
    case 'harsh_brake':
      return {
        title: 'Harsh braking',
        detail: `Speed fell ${inc.evidence.speedDropKmh?.toFixed(0)} km/h in ~1 s — sudden stop or obstacle. ${reports}.`,
      };
    case 'congestion':
      return {
        title: 'Traffic disturbance',
        detail: `Crawl / stop-go for ${inc.evidence.durationSec?.toFixed(0)} s (≈${inc.evidence.speedKmh?.toFixed(0)} km/h). ${reports} on this corridor.`,
      };
    case 'possible_work_zone':
      return {
        title: 'Likely construction or blockage',
        detail: `Slow traffic plus rough ride for ${inc.evidence.durationSec?.toFixed(0)} s — typical of works, debris, or a lane closure. ${reports}.`,
      };
    case 'swerve':
      return {
        title: 'Sudden swerve',
        detail: `High rotation rate (${inc.evidence.gyroRadS?.toFixed(2)} rad/s) while moving — possible dodge around a hazard. ${reports}.`,
      };
    default:
      return {title: meta.label, detail: meta.label};
  }
}

function detectOneSession(session: ParsedSession): {
  points: RoadIncident[];
  segments: SlowSegment[];
} {
  const samples = session.samples;
  const n = samples.length;
  const verts = samples.map(vertDev);
  const rough = samples.map(roughness);
  const gyros = samples.map(gyroMag);
  const speeds = samples.map(speedOf);
  const points: RoadIncident[] = [];
  const used = new Set<number>();

  const emitPoint = (
    i: number,
    kind: IncidentKind,
    evidence: RoadIncident['evidence'],
    peak: number,
  ) => {
    const s = samples[i];
    if (!hasGps(s) || used.has(i)) {
      return;
    }
    used.add(i);
    const base: Omit<RoadIncident, 'detail' | 'title'> = {
      id: `${session.meta.sessionId ?? 's'}-${kind}-${i}`,
      kind,
      latitude: s.latitude!,
      longitude: s.longitude!,
      timeMs: s.timeMs,
      sampleIndex: i,
      sessionId: session.meta.sessionId,
      severity: severityFrom(kind, 1, peak),
      confidence: Math.min(0.92, 0.45 + peak / 12),
      reportCount: 1,
      evidence,
    };
    const copy = detailFor(base);
    points.push({...base, ...copy});
  };

  const slowRanges: {start: number; end: number}[] = [];
  let slowStart: number | null = null;
  let gap = 0;
  const edge = Math.min(5, Math.floor(n / 10));
  for (let i = 0; i < n; i++) {
    const spd = speeds[i];
    const crawling = spd != null && spd < SLOW_MPS && hasGps(samples[i]);
    const inEdge = i < edge || i > n - edge - 1;
    if (crawling && !inEdge) {
      if (slowStart == null) {
        slowStart = i;
      }
      gap = 0;
    } else if (slowStart != null) {
      gap++;
      if (gap > SLOW_GAP_TOLERANCE) {
        const end = i - gap;
        if (end - slowStart + 1 >= SLOW_MIN_SAMPLES) {
          slowRanges.push({start: slowStart, end});
        }
        slowStart = null;
        gap = 0;
      }
    }
  }
  if (slowStart != null) {
    const end = n - 1 - gap;
    if (end - slowStart + 1 >= SLOW_MIN_SAMPLES) {
      slowRanges.push({start: slowStart, end});
    }
  }

  const segments: SlowSegment[] = [];
  const slowIndex = new Set<number>();
  const workIndex = new Set<number>();

  for (const range of slowRanges) {
    let vertSum = 0;
    let vertN = 0;
    let spdSum = 0;
    let spdN = 0;
    const positions: [number, number][] = [];
    for (let i = range.start; i <= range.end; i++) {
      slowIndex.add(i);
      const s = samples[i];
      if (hasGps(s)) {
        positions.push([s.latitude!, s.longitude!]);
      }
      if (rough[i] != null) {
        vertSum += rough[i]!;
        vertN++;
      }
      if (speeds[i] != null) {
        spdSum += speeds[i]!;
        spdN++;
      }
    }
    const meanVert = vertN ? vertSum / vertN : 0;
    const meanSpd = spdN ? spdSum / spdN : 0;
    const durationSec =
      (samples[range.end].timeMs - samples[range.start].timeMs) / 1000;
    const isWorks = meanVert >= 0.85 && durationSec >= 12;
    const kind: SlowSegment['kind'] = isWorks
      ? 'possible_work_zone'
      : 'congestion';
    if (isWorks) {
      for (let i = range.start; i <= range.end; i++) {
        workIndex.add(i);
      }
    }
    const mid = Math.floor((range.start + range.end) / 2);
    emitPoint(
      mid,
      kind,
      {
        speedKmh: meanSpd * 3.6,
        durationSec,
        vertAccelMps2: meanVert || undefined,
      },
      isWorks ? 5 + meanVert : 2 + meanVert,
    );
    if (positions.length > 1) {
      segments.push({
        id: `${session.meta.sessionId ?? 's'}-${kind}-${range.start}`,
        kind,
        positions,
        reportCount: 1,
        sessionId: session.meta.sessionId,
      });
    }
  }

  for (let i = 1; i < n - 1; i++) {
    const v = verts[i];
    const spd = speeds[i];
    if (v == null || spd == null || spd < 2 || !hasGps(samples[i])) {
      continue;
    }
    const prev = verts[i - 1] ?? 0;
    const next = verts[i + 1] ?? 0;
    const isolated = v >= POTHOLE_VERT && v > prev * 1.55 && v > next * 1.55;
    if (isolated && !slowIndex.has(i)) {
      emitPoint(
        i,
        'pothole',
        {vertAccelMps2: v, speedKmh: spd * 3.6},
        v,
      );
    }
  }

  for (let i = 0; i <= n - ROUGH_WINDOW; i++) {
    if (slowIndex.has(i)) {
      continue;
    }
    let sum = 0;
    let c = 0;
    let peak = 0;
    for (let k = 0; k < ROUGH_WINDOW; k++) {
      const r = rough[i + k];
      if (r == null) {
        continue;
      }
      sum += r;
      c++;
      peak = Math.max(peak, verts[i + k] ?? 0);
    }
    const mean = c ? sum / c : 0;
    if (mean >= ROUGH_MEAN_VERT && peak < POTHOLE_VERT * 1.35) {
      const mid = i + Math.floor(ROUGH_WINDOW / 2);
      if (!used.has(mid) && hasGps(samples[mid])) {
        emitPoint(
          mid,
          'rough_surface',
          {
            vertAccelMps2: mean,
            durationSec: ROUGH_WINDOW,
            speedKmh: (speeds[mid] ?? 0) * 3.6,
          },
          mean,
        );
        i += ROUGH_WINDOW - 1;
      }
    }
  }

  for (let i = 1; i < n; i++) {
    const a = speeds[i - 1];
    const b = speeds[i];
    if (a == null || b == null) {
      continue;
    }
    const drop = a - b;
    if (
      drop >= BRAKE_DROP_MPS &&
      hasGps(samples[i]) &&
      !slowIndex.has(i) &&
      !slowIndex.has(i - 1)
    ) {
      emitPoint(
        i,
        'harsh_brake',
        {speedDropKmh: drop * 3.6, speedKmh: b * 3.6},
        drop,
      );
    }
  }

  for (let i = 1; i < n - 1; i++) {
    const g = gyros[i];
    const spd = speeds[i];
    if (g == null || spd == null || spd < 3.5 || workIndex.has(i)) {
      continue;
    }
    const prev = gyros[i - 1] ?? 0;
    const next = gyros[i + 1] ?? 0;
    if (g >= SWERVE_GYRO && g > prev * 1.8 && g > next * 1.8 && hasGps(samples[i])) {
      emitPoint(i, 'swerve', {gyroRadS: g, speedKmh: spd * 3.6}, g * 8);
    }
  }

  return {points, segments};
}

function clusterPoints(incidents: RoadIncident[]): RoadIncident[] {
  const groups: RoadIncident[][] = [];
  for (const inc of incidents) {
    let placed = false;
    for (const g of groups) {
      const seed = g[0];
      if (seed.kind !== inc.kind) {
        continue;
      }
      const radius = CLUSTER_M[inc.kind];
      const near = g.some(
        x =>
          haversineM(x.latitude, x.longitude, inc.latitude, inc.longitude) <=
          radius,
      );
      if (near) {
        g.push(inc);
        placed = true;
        break;
      }
    }
    if (!placed) {
      groups.push([inc]);
    }
  }

  return groups.map((g, gi) => {
    const lat = g.reduce((s, x) => s + x.latitude, 0) / g.length;
    const lon = g.reduce((s, x) => s + x.longitude, 0) / g.length;
    const phones = new Set(g.map(x => x.sessionId ?? x.id));
    const reports = phones.size;
    const peak = Math.max(
      0,
      ...g.map(
        x =>
          x.evidence.vertAccelMps2 ??
          x.evidence.speedDropKmh ??
          (x.evidence.gyroRadS ?? 0) * 8 ??
          0,
      ),
    );
    const duration = Math.max(0, ...g.map(x => x.evidence.durationSec ?? 0));
    const meanSpeed =
      g.reduce((s, x) => s + (x.evidence.speedKmh ?? 0), 0) / g.length;
    const base: Omit<RoadIncident, 'detail' | 'title'> = {
      ...g[0],
      id: `cluster-${g[0].kind}-${gi}`,
      latitude: lat,
      longitude: lon,
      reportCount: reports,
      confidence: Math.min(0.97, 0.4 + reports * 0.07 + peak / 20),
      severity: severityFrom(g[0].kind, reports, peak),
      evidence: {
        ...g[0].evidence,
        vertAccelMps2:
          g[0].evidence.vertAccelMps2 != null
            ? Math.max(...g.map(x => x.evidence.vertAccelMps2 ?? 0))
            : undefined,
        speedDropKmh:
          g[0].evidence.speedDropKmh != null
            ? Math.max(...g.map(x => x.evidence.speedDropKmh ?? 0))
            : undefined,
        gyroRadS:
          g[0].evidence.gyroRadS != null
            ? Math.max(...g.map(x => x.evidence.gyroRadS ?? 0))
            : undefined,
        durationSec: duration || g[0].evidence.durationSec,
        speedKmh: meanSpeed || g[0].evidence.speedKmh,
      },
    };
    const copy = detailFor(base);
    return {...base, ...copy};
  });
}

function clusterSegments(segments: SlowSegment[]): SlowSegment[] {
  const groups: SlowSegment[][] = [];
  const mid = (s: SlowSegment): [number, number] => {
    const p = s.positions[Math.floor(s.positions.length / 2)];
    return p;
  };
  for (const seg of segments) {
    let placed = false;
    const [lat, lon] = mid(seg);
    for (const g of groups) {
      if (g[0].kind !== seg.kind) {
        continue;
      }
      const [slat, slon] = mid(g[0]);
      if (haversineM(lat, lon, slat, slon) <= CLUSTER_SEGMENT_M) {
        g.push(seg);
        placed = true;
        break;
      }
    }
    if (!placed) {
      groups.push([seg]);
    }
  }
  return groups.map((g, i) => {
    const longest = g.reduce((a, b) =>
      a.positions.length >= b.positions.length ? a : b,
    );
    return {
      ...longest,
      id: `seg-${longest.kind}-${i}`,
      reportCount: new Set(g.map(x => x.sessionId ?? x.id)).size,
    };
  });
}

function summarize(
  phones: number,
  incidents: RoadIncident[],
): DetectionResult['summary'] {
  const count = (k: IncidentKind) =>
    incidents.filter(i => i.kind === k).length;
  return {
    phones,
    potholes: count('pothole'),
    congestion: count('congestion'),
    workZones: count('possible_work_zone'),
    brakes: count('harsh_brake'),
    rough: count('rough_surface'),
    swerves: count('swerve'),
    total: incidents.length,
  };
}

export function detectFromSessions(sessions: ParsedSession[]): DetectionResult {
  if (sessions.length === 0) {
    return {
      incidents: [],
      slowSegments: [],
      summary: {
        phones: 0,
        potholes: 0,
        congestion: 0,
        workZones: 0,
        brakes: 0,
        rough: 0,
        swerves: 0,
        total: 0,
      },
    };
  }
  const allPoints: RoadIncident[] = [];
  const allSegs: SlowSegment[] = [];
  for (const session of sessions) {
    const {points, segments} = detectOneSession(session);
    allPoints.push(...points);
    allSegs.push(...segments);
  }
  const minCrowd = sessions.length >= 6 ? Math.max(3, Math.ceil(sessions.length * 0.2)) : 1;
  const incidents = clusterPoints(allPoints)
    .filter(inc => {
      if (inc.kind === 'congestion' || inc.kind === 'rough_surface') {
        return inc.reportCount >= minCrowd;
      }
      return true;
    })
    .sort((a, b) => {
      const rank = {high: 0, medium: 1, low: 2};
      return rank[a.severity] - rank[b.severity] || b.reportCount - a.reportCount;
    });
  const slowSegments = clusterSegments(allSegs).filter(seg => {
    if (sessions.length >= 6) {
      return seg.reportCount >= minCrowd;
    }
    return true;
  });
  return {
    incidents,
    slowSegments,
    summary: summarize(sessions.length, incidents),
  };
}

export function speedColor(speedMps: number | undefined): string {
  const kmh = (speedMps ?? 0) * 3.6;
  if (kmh < 8) {
    return '#ef4444';
  }
  if (kmh < 18) {
    return '#f97316';
  }
  if (kmh < 32) {
    return '#eab308';
  }
  return '#22c55e';
}
