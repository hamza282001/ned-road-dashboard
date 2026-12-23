import type {ParsedSession, SampleRow, SessionMeta} from './types';

const GPS_KEYS = new Set(['timeMs', 'latitude', 'longitude', 'altitude', 'speed']);

function isSessionHeader(obj: Record<string, unknown>): boolean {
  return 'sessionId' in obj && !('timeMs' in obj);
}

function rowFromObject(obj: Record<string, unknown>): SampleRow | null {
  const timeMs = obj.timeMs;
  if (typeof timeMs !== 'number') {
    return null;
  }
  const sensors: Record<string, number[]> = {};
  const sample: SampleRow = {timeMs, sensors};

  if (typeof obj.latitude === 'number') {
    sample.latitude = obj.latitude;
  }
  if (typeof obj.longitude === 'number') {
    sample.longitude = obj.longitude;
  }
  if (typeof obj.altitude === 'number') {
    sample.altitude = obj.altitude;
  }
  if (typeof obj.speed === 'number') {
    sample.speed = obj.speed;
  }

  for (const [key, value] of Object.entries(obj)) {
    if (GPS_KEYS.has(key)) {
      continue;
    }
    if (Array.isArray(value) && value.every(v => typeof v === 'number')) {
      sensors[key] = value as number[];
    }
  }

  return sample;
}

export function parseJsonl(text: string, fileName?: string): ParsedSession {
  const meta: SessionMeta = {fileName};
  const samples: SampleRow[] = [];
  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);

  for (const line of lines) {
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (isSessionHeader(obj)) {
      if (typeof obj.sessionId === 'string') {
        meta.sessionId = obj.sessionId;
      }
      if (typeof obj.startedAtMs === 'number') {
        meta.startedAtMs = obj.startedAtMs;
      }
      if (obj.endedAtMs === null || typeof obj.endedAtMs === 'number') {
        meta.endedAtMs = obj.endedAtMs as number | null;
      }
      continue;
    }
    const row = rowFromObject(obj);
    if (row) {
      samples.push(row);
    }
  }

  samples.sort((a, b) => a.timeMs - b.timeMs);
  return {meta, samples};
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

export function parseCsv(text: string, fileName?: string): ParsedSession {
  const meta: SessionMeta = {fileName};
  const samples: SampleRow[] = [];
  const lines = text.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));

  if (lines.length < 2) {
    return {meta, samples};
  }

  const header = parseCsvLine(lines[0]).map(h => h.trim());
  const idx = (name: string) => header.indexOf(name);

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const timeMs = Number(cols[idx('timeMs')]);
    if (!Number.isFinite(timeMs)) {
      continue;
    }
    const row: SampleRow = {timeMs, sensors: {}};
    const lat = cols[idx('latitude')];
    const lon = cols[idx('longitude')];
    if (lat) {
      row.latitude = Number(lat);
    }
    if (lon) {
      row.longitude = Number(lon);
    }
    const alt = cols[idx('altitude')];
    if (alt) {
      row.altitude = Number(alt);
    }
    const speed = cols[idx('speed')];
    if (speed) {
      row.speed = Number(speed);
    }

    const sensorCol = idx('sensor');
    const valuesCol = idx('values');
    const sensorsJsonCol = idx('sensors_json');

    if (sensorsJsonCol >= 0 && cols[sensorsJsonCol]) {
      try {
        const parsed = JSON.parse(cols[sensorsJsonCol]) as Record<string, number[]>;
        Object.assign(row.sensors, parsed);
      } catch {
        /* ignore */
      }
    } else if (sensorCol >= 0 && valuesCol >= 0 && cols[sensorCol]) {
      const name = cols[sensorCol];
      const parts = cols[valuesCol].split(';').map(Number).filter(n => !Number.isNaN(n));
      row.sensors[name] = parts;
    }

    samples.push(row);
  }

  samples.sort((a, b) => a.timeMs - b.timeMs);
  return {meta, samples};
}

export function parseExportFile(file: File): Promise<ParsedSession> {
  return file.text().then(text => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.csv')) {
      return parseCsv(text, file.name);
    }
    return parseJsonl(text, file.name);
  });
}