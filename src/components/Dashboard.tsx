import {type ReactNode, useCallback, useMemo, useState} from 'react';
import {DEMO_LOCATION_LABEL, getDemoSession} from '../demoSession';
import {parseExportFile} from '../parseSession';
import {computeStats, formatDuration, formatTime} from '../stats';
import type {ParsedSession, SampleRow} from '../types';
import {SessionMap} from './SessionMap';

export function Dashboard() {
  const [session, setSession] = useState<ParsedSession | null>(() => getDemoSession());
  const [isDemo, setIsDemo] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const stats = useMemo(
    () => (session ? computeStats(session) : null),
    [session],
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
      setIsDemo(false);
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
            <p className="brand-sub">Fleet session analytics</p>
          </div>
          {isDemo && (
            <span className="demo-badge" title={DEMO_LOCATION_LABEL}>
              Demo · {DEMO_LOCATION_LABEL}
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
                  label="Route distance"
                  value={`${stats.distanceKm.toFixed(2)} km`}
                />
                <Metric
                  label="Max speed"
                  value={`${(stats.maxSpeedMps * 3.6).toFixed(0)} km/h`}
                />
                <Metric label="Snapshots" value={String(stats.pointCount)} />
                <Metric
                  label="Duration"
                  value={formatDuration(stats.durationMs)}
                />
              </div>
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

        <footer className="sidebar-footer">
          Processed locally in your browser · Map © OpenStreetMap
        </footer>
      </aside>

      <main className="map-wrap">
        {session && hasGps && (
          <>
            <div className="map-overlay">
              <h2>{isDemo ? DEMO_LOCATION_LABEL : 'Recording route'}</h2>
              {stats && (
                <p>
                  {stats.gpsPointCount} GPS fixes · {stats.distanceKm.toFixed(1)} km
                </p>
              )}
            </div>
            <SessionMap
              key={session.meta.sessionId ?? session.meta.fileName ?? 'map'}
              path={gpsPath}
              selected={
                selectedSample && typeof selectedSample.latitude === 'number'
                  ? selectedSample
                  : null
              }
              onSelect={row => {
                const idx = session.samples.indexOf(row);
                if (idx >= 0) {
                  setSelectedIndex(idx);
                }
              }}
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