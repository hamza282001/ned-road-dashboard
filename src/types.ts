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

/** Events inferred from phone IMU + GPS (not a camera). */
export type IncidentKind =
  | 'pothole'
  | 'rough_surface'
  | 'harsh_brake'
  | 'congestion'
  | 'possible_work_zone'
  | 'swerve';

export type IncidentSeverity = 'low' | 'medium' | 'high';

export type RoadIncident = {
  id: string;
  kind: IncidentKind;
  title: string;
  detail: string;
  latitude: number;
  longitude: number;
  timeMs: number;
  sampleIndex: number;
  sessionId?: string;
  severity: IncidentSeverity;
  confidence: number;
  reportCount: number;
  evidence: {
    vertAccelMps2?: number;
    speedKmh?: number;
    speedDropKmh?: number;
    gyroRadS?: number;
    durationSec?: number;
  };
};

export type SlowSegment = {
  id: string;
  kind: 'congestion' | 'possible_work_zone';
  positions: [number, number][];
  reportCount: number;
  sessionId?: string;
};

export type DetectionSummary = {
  phones: number;
  potholes: number;
  congestion: number;
  workZones: number;
  brakes: number;
  rough: number;
  swerves: number;
  total: number;
};

export type DetectionResult = {
  incidents: RoadIncident[];
  slowSegments: SlowSegment[];
  summary: DetectionSummary;
};