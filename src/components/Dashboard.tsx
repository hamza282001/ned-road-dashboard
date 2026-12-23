import {useCallback, useMemo, useState} from 'react';
import {getDemoSession} from '../demoSession';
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

  return (
    <div className="dash">
      <aside className="sidebar">
        <header className="brand">
          <h1>NED Road Monitoring</h1>
          <p>Session dashboard · OpenStreetMap</p>
          {isDemo && <span className="demo-badge">Demo data</span>}
        </header>

        <label className="upload">
          <span>Load export (JSONL or CSV)</span>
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

        {isDemo && (
          <p className="hint demo-hint">
            Showing a sample drive with GPS and sensors. Upload your own export to
            replace it.
          </p>
        )}

        <p className="hint">
          Data stays in your browser. No API keys. Map tiles from{' '}
          <a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>
          .
        </p>

        {session && stats && (
          <>
            <section className="card">
              <h2>Session</h2>
              <dl>
                <dt>File</dt>
                <dd>{session.meta.fileName ?? '—'}</dd>
                <dt>Session ID</dt>
                <dd className="mono">{session.meta.sessionId ?? '—'}</dd>
                <dt>Started</dt>
                <dd>
                  {session.meta.startedAtMs
                    ? formatTime(session.meta.startedAtMs)
                    : '—'}
                </dd>
                <dt>Duration</dt>
                <dd>{formatDuration(stats.durationMs)}</dd>
              </dl>
            </section>

            <section className="card">
              <h2>Summary</h2>
              <dl>
                <dt>Snapshots</dt>
                <dd>{stats.pointCount}</dd>
                <dt>GPS points</dt>
                <dd>{stats.gpsPointCount}</dd>
                <dt>Route length</dt>
                <dd>{stats.distanceKm.toFixed(2)} km</dd>
                <dt>Max speed</dt>
                <dd>{(stats.maxSpeedMps * 3.6).toFixed(1)} km/h</dd>
                <dt>Sensors</dt>
                <dd>{stats.sensorKeys.join(', ') || '—'}</dd>
              </dl>
            </section>

            <section className="card">
              <h2>Timeline</h2>
              <input
                type="range"
                className="slider"
                min={0}
                max={Math.max(0, session.samples.length - 1)}
                value={selectedIndex}
                onChange={e => setSelectedIndex(Number(e.target.value))}
              />
              <p className="mono small">
                {selectedSample
                  ? `${formatTime(selectedSample.timeMs)} · index ${selectedIndex}`
                  : '—'}
              </p>
            </section>

            {selectedSample && (
              <section className="card">
                <h2>Selected row</h2>
                <dl>
                  <dt>timeMs</dt>
                  <dd className="mono">{selectedSample.timeMs}</dd>
                  {selectedSample.latitude != null && (
                    <>
                      <dt>latitude</dt>
                      <dd>{selectedSample.latitude.toFixed(6)}</dd>
                    </>
                  )}
                  {selectedSample.longitude != null && (
                    <>
                      <dt>longitude</dt>
                      <dd>{selectedSample.longitude.toFixed(6)}</dd>
                    </>
                  )}
                  {selectedSample.altitude != null && (
                    <>
                      <dt>altitude (m)</dt>
                      <dd>{selectedSample.altitude.toFixed(1)}</dd>
                    </>
                  )}
                  {selectedSample.speed != null && (
                    <>
                      <dt>speed (m/s)</dt>
                      <dd>{selectedSample.speed.toFixed(2)}</dd>
                    </>
                  )}
                </dl>
                {Object.entries(selectedSample.sensors).map(([name, values]) => (
                  <div key={name} className="sensor-block">
                    <strong>{name}</strong>
                    <code>{values.map(v => v.toFixed(4)).join(', ')}</code>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </aside>

      <main className="map-wrap">
        {session && !hasGps && (
          <div className="map-placeholder">
            This file has no latitude/longitude. Grant location permission and
            record again, or check GPS in the export.
          </div>
        )}
        {session && hasGps && (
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
        )}
      </main>
    </div>
  );
}