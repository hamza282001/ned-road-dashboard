import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useMemo,
  useState,
} from 'react';
import {detectFromSessions, INCIDENT_META} from '../detectIncidents';
import {
  DEMO_FLEET_SIZE,
  DEMO_LOCATION_LABEL,
  getDemoFleet,
  getDemoSession,
} from '../demoSession';
import {parseExportFile} from '../parseSession';
import {computeStats, formatDuration, formatTime} from '../stats';
import type {IncidentKind, ParsedSession, RoadIncident, SampleRow} from '../types';
import {SessionMap} from './SessionMap';

const ALL_KINDS = Object.keys(INCIDENT_META) as IncidentKind[];

export function Dashboard() {
  const [session, setSession] = useState<ParsedSession | null>(() =>
    getDemoSession(),
  );
  const [fleet, setFleet] = useState<ParsedSession[] | null>(() => getDemoFleet());
  const [isDemo, setIsDemo] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeKinds, setActiveKinds] = useState<Set<IncidentKind>>(
    () => new Set(ALL_KINDS),
  );
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    null,
  );

  const stats = useMemo(
    () => (session ? computeStats(session) : null),
    [session],
  );

  const detection = useMemo(
    () => detectFromSessions(fleet ?? (session ? [session] : [])),
    [fleet, session],
  );

  const visibleAlerts = useMemo(
    () => detection.incidents.filter(i => activeKinds.has(i.kind)),
    [detection.incidents, activeKinds],
  );

  const gpsPath = useMemo(() => {
    if (!session) {
      return [];
    }
    return session.samples.filter(
      s =>
        typeof s.latitude === 'number' &&
        typeof s.longitude === 'number' &&
        Math.abs(s.latitude) <= 90 &&
        Math.abs(s.longitude) <= 180,
    );
  }, [session]);

  const selectedSample: SampleRow | null =
    session?.samples[selectedIndex] ?? gpsPath[0] ?? null;

  const selectIncident = useCallback(
    (inc: RoadIncident) => {
      setSelectedIncidentId(inc.id);
      if (!session) {
        return;
      }
      let best = 0;
      let bestD = Infinity;
      session.samples.forEach((s, idx) => {
        if (typeof s.latitude !== 'number' || typeof s.longitude !== 'number') {
          return;
        }
        const d =
          (s.latitude - inc.latitude) ** 2 + (s.longitude - inc.longitude) ** 2;
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      });
      setSelectedIndex(best);
    },
    [session],
  );

  const resetDemo = useCallback(() => {
    const nextFleet = getDemoFleet();
    setFleet(nextFleet);
    setSession(nextFleet[0]);
    setIsDemo(true);
    setError(null);
    setSelectedIndex(0);
    setSelectedIncidentId(null);
    setActiveKinds(new Set(ALL_KINDS));
  }, []);

  const onFile = useCallback(async (file: File) => {
    setError(null);
    try {
      const parsed = await parseExportFile(file);
      if (parsed.samples.length === 0) {
        setError('No sample rows found in this file.');
        setSession(null);
        return;
      }
      setSession(parsed);
      setFleet([parsed]);
      setIsDemo(false);
      setSelectedIncidentId(null);
      const firstGps = parsed.samples.findIndex(
        s => typeof s.latitude === 'number' && typeof s.longitude === 'number',
      );
      setSelectedIndex(firstGps >= 0 ? firstGps : 0);
    } catch (e) {
      setError(String(e));
      setSession(null);
    }
  }, []);

  const hasGps = gpsPath.length > 0;
  const progressPct =
    session && session.samples.length > 1
      ? (selectedIndex / (session.samples.length - 1)) * 100
      : 0;

  return (
    <div className="dash">
      <aside className="sidebar">
        <header className="brand">
          <div className="brand-mark" aria-hidden>
            NED
          </div>
          <div>
            <h1>Road Monitoring</h1>
            <p className="brand-sub">Crowd-sourced road conditions</p>
          </div>
          {isDemo && (
            <span className="demo-badge" title={DEMO_LOCATION_LABEL}>
              Demo fleet · {DEMO_FLEET_SIZE} phones · {DEMO_LOCATION_LABEL}
            </span>
          )}
        </header>

        <label className="upload-zone">
          <span className="upload-icon">↑</span>
          <span className="upload-title">Import recording</span>
          <span className="upload-sub">JSONL or CSV from the mobile app</span>
          <input
            type="file"
            accept=".jsonl,.json,.csv"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) {
                void onFile(f);
              }
            }}
          />
        </label>

        {error && <p className="error">{error}</p>}

        {session && stats && (
          <>
            <Section title="Overview">
              <div className="metric-grid">
                <Metric
                  label="Phones"
                  value={String(detection.summary.phones)}
                />
                <Metric
                  label="Road alerts"
                  value={String(detection.summary.total)}
                />
                <Metric
                  label="Potholes"
                  value={String(detection.summary.potholes)}
                />
                <Metric
                  label="Traffic / works"
                  value={String(
                    detection.summary.congestion + detection.summary.workZones,
                  )}
                />
                <Metric
                  label="Route distance"
                  value={`${stats.distanceKm.toFixed(2)} km`}
                />
                <Metric
                  label="Max speed"
                  value={`${(stats.maxSpeedMps * 3.6).toFixed(0)} km/h`}
                />
              </div>
            </Section>

            <Section title="Detected on this corridor">
              <p className="hint">
                From accelerometer jolts, gyro swerves, and GPS speed — not
                cameras. Markers grow with how many phones report the same spot.
              </p>
              <div className="filter-row" role="group" aria-label="Alert types">
                {ALL_KINDS.map(kind => {
                  const meta = INCIDENT_META[kind];
                  const on = activeKinds.has(kind);
                  const n = detection.incidents.filter(i => i.kind === kind)
                    .length;
                  return (
                    <button
                      key={kind}
                      type="button"
                      className={`filter-chip${on ? ' is-on' : ''}`}
                      style={{'--inc': meta.color} as CSSProperties}
                      onClick={() => {
                        setActiveKinds(prev => {
                          const next = new Set(prev);
                          if (next.has(kind)) {
                            next.delete(kind);
                          } else {
                            next.add(kind);
                          }
                          return next.size ? next : new Set(ALL_KINDS);
                        });
                      }}>
                      <span className="filter-dot" />
                      {meta.short}
                      <span className="filter-n">{n}</span>
                    </button>
                  );
                })}
              </div>
              <ul className="alert-list">
                {visibleAlerts.length === 0 && (
                  <li className="alert-empty">No alerts in this filter.</li>
                )}
                {visibleAlerts.map(inc => (
                  <li key={inc.id}>
                    <button
                      type="button"
                      className={`alert-item${selectedIncidentId === inc.id ? ' is-selected' : ''}`}
                      onClick={() => selectIncident(inc)}>
                      <span
                        className="alert-letter"
                        style={{background: INCIDENT_META[inc.kind].color}}>
                        {INCIDENT_META[inc.kind].letter}
                      </span>
                      <span className="alert-body">
                        <span className="alert-title">{inc.title}</span>
                        <span className="alert-meta">
                          {inc.reportCount} phone
                          {inc.reportCount === 1 ? '' : 's'} · {inc.severity}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Session">
              <dl className="data-list">
                <dt>Location</dt>
                <dd>{isDemo ? DEMO_LOCATION_LABEL : 'From upload'}</dd>
                <dt>File</dt>
                <dd>{session.meta.fileName ?? '—'}</dd>
                <dt>Session ID</dt>
                <dd className="mono truncate">
                  {session.meta.sessionId ?? '—'}
                </dd>
                <dt>Started</dt>
                <dd>
                  {session.meta.startedAtMs
                    ? formatTime(session.meta.startedAtMs)
                    : '—'}
                </dd>
                <dt>Duration</dt>
                <dd>{formatDuration(stats.durationMs)}</dd>
              </dl>
            </Section>

            <Section title="Timeline">
              <div className="timeline-head">
                <span>{selectedSample ? formatTime(selectedSample.timeMs) : '—'}</span>
                <span className="muted">
                  {selectedIndex + 1} / {session.samples.length}
                </span>
              </div>
              <div className="timeline-track">
                <div
                  className="timeline-fill"
                  style={{width: `${progressPct}%`}}
                />
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={Math.max(0, session.samples.length - 1)}
                value={selectedIndex}
                onChange={e => setSelectedIndex(Number(e.target.value))}
              />
            </Section>

            {selectedSample && (
              <Section title="Selected sample">
                <div className="gps-grid">
                  <GpsChip label="Lat" value={selectedSample.latitude?.toFixed(6)} />
                  <GpsChip label="Lon" value={selectedSample.longitude?.toFixed(6)} />
                  <GpsChip
                    label="Alt (m)"
                    value={selectedSample.altitude?.toFixed(1)}
                  />
                  <GpsChip
                    label="Speed"
                    value={
                      selectedSample.speed != null
                        ? `${(selectedSample.speed * 3.6).toFixed(1)} km/h`
                        : undefined
                    }
                  />
                </div>
                <label className="field-label">Sensors</label>
                <div className="sensor-grid">
                  {Object.entries(selectedSample.sensors).map(([name, values]) => (
                    <div key={name} className="sensor-card">
                      <span className="sensor-name">{name}</span>
                      <span className="sensor-values">
                        {values.map(v => v.toFixed(3)).join(' · ')}
                      </span>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </>
        )}

        {!isDemo && (
          <button type="button" className="text-btn" onClick={resetDemo}>
            Reset to Gulshan demo fleet
          </button>
        )}

        <footer className="sidebar-footer">
          Inferred from phone IMU + GPS in the browser · Map © OpenStreetMap
        </footer>
      </aside>

      <main className="map-wrap">
        {session && hasGps && (
          <>
            <div className="map-overlay">
              <h2>{isDemo ? DEMO_LOCATION_LABEL : 'Recording route'}</h2>
              {stats && (
                <p>
                  {detection.summary.phones} phone
                  {detection.summary.phones === 1 ? '' : 's'} ·{' '}
                  {detection.summary.total} alerts · {stats.distanceKm.toFixed(1)}{' '}
                  km
                </p>
              )}
              <ul className="map-legend">
                <li>
                  <i className="lg-speed lg-slow" /> Crawl / jam
                </li>
                <li>
                  <i className="lg-speed lg-ok" /> Free flow
                </li>
                <li>
                  <i className="lg-dot" style={{background: '#f43f5e'}} /> Pothole
                </li>
                <li>
                  <i className="lg-dot" style={{background: '#ef4444'}} /> Works
                </li>
              </ul>
            </div>
            <SessionMap
              key={session.meta.sessionId ?? session.meta.fileName ?? 'map'}
              path={gpsPath}
              selected={
                selectedSample && typeof selectedSample.latitude === 'number'
                  ? selectedSample
                  : null
              }
              incidents={detection.incidents}
              slowSegments={detection.slowSegments}
              activeKinds={activeKinds}
              selectedIncidentId={selectedIncidentId}
              onSelectSample={row => {
                const idx = session.samples.indexOf(row);
                if (idx >= 0) {
                  setSelectedIndex(idx);
                }
              }}
              onSelectIncident={selectIncident}
            />
          </>
        )}
        {session && !hasGps && (
          <div className="map-placeholder">
            No GPS in this file. Record with location permission enabled.
          </div>
        )}
      </main>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <h2 className="panel-title">{title}</h2>
      {children}
    </section>
  );
}

function Metric({label, value}: {label: string; value: string}) {
  return (
    <div className="metric">
      <span className="metric-value">{value}</span>
      <span className="metric-label">{label}</span>
    </div>
  );
}

function GpsChip({label, value}: {label: string; value?: string}) {
  return (
    <div className="gps-chip">
      <span className="gps-chip-label">{label}</span>
      <span className="gps-chip-value">{value ?? '—'}</span>
    </div>
  );
}