export type SessionMeta = {
  sessionId?: string;
  startedAtMs?: number;
  endedAtMs?: number | null;
  fileName?: string;
};

/** One merged row: unique timeMs + GPS + sensor arrays. */
export type SampleRow = {
  timeMs: number;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  speed?: number;
  sensors: Record<string, number[]>;
};

export type ParsedSession = {
  meta: SessionMeta;
  samples: SampleRow[];
};

export type SessionStats = {
  pointCount: number;
  gpsPointCount: number;
  durationMs: number;
  distanceKm: number;
  maxSpeedMps: number;
  sensorKeys: string[];
};