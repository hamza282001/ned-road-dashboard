import L from 'leaflet';
import {useEffect} from 'react';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import {INCIDENT_META, speedColor} from '../detectIncidents';
import type {IncidentKind, RoadIncident, SampleRow, SlowSegment} from '../types';

const OSM_TILE = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

type Props = {
  path: SampleRow[];
  selected: SampleRow | null;
  incidents: RoadIncident[];
  slowSegments: SlowSegment[];
  activeKinds: Set<IncidentKind>;
  selectedIncidentId: string | null;
  onSelectSample: (row: SampleRow) => void;
  onSelectIncident: (inc: RoadIncident) => void;
};

function divIcon(className: string, html: string, size = 28) {
  return L.divIcon({
    className: 'leaflet-custom-marker',
    html: `<span class="map-pin ${className}">${html}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function incidentIcon(inc: RoadIncident, selected: boolean) {
  const meta = INCIDENT_META[inc.kind];
  const count =
    inc.reportCount > 1
      ? `<em class="inc-count">${inc.reportCount}</em>`
      : '';
  return L.divIcon({
    className: 'leaflet-custom-marker',
    html: `<span class="inc-marker inc-${inc.kind}${selected ? ' is-selected' : ''}" style="--inc:${meta.color}"><b>${meta.letter}</b>${count}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function FitBounds({path}: {path: SampleRow[]}) {
  const map = useMap();
  useEffect(() => {
    if (path.length === 0) {
      return;
    }
    const bounds = L.latLngBounds(
      path.map(p => [p.latitude!, p.longitude!] as L.LatLngTuple),
    );
    map.invalidateSize();
    map.fitBounds(bounds, {
      padding: [36, 36],
    });
  }, [map, path]);
  return null;
}

function PanToSelected({selected}: {selected: SampleRow | null}) {
  const map = useMap();
  useEffect(() => {
    if (
      selected &&
      typeof selected.latitude === 'number' &&
      typeof selected.longitude === 'number'
    ) {
      map.panTo([selected.latitude, selected.longitude], {animate: true});
    }
  }, [map, selected]);
  return null;
}

function speedSegments(path: SampleRow[]): {
  positions: L.LatLngTuple[];
  color: string;
}[] {
  const segs: {positions: L.LatLngTuple[]; color: string}[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const color = speedColor(b.speed);
    const last = segs[segs.length - 1];
    const pair: L.LatLngTuple[] = [
      [a.latitude!, a.longitude!],
      [b.latitude!, b.longitude!],
    ];
    if (last && last.color === color) {
      last.positions.push(pair[1]);
    } else {
      segs.push({positions: pair, color});
    }
  }
  return segs;
}

export function SessionMap({
  path,
  selected,
  incidents,
  slowSegments,
  activeKinds,
  selectedIncidentId,
  onSelectSample,
  onSelectIncident,
}: Props) {
  const start = path[0];
  const end = path[path.length - 1];
  const center: L.LatLngTuple =
    path.length > 0
      ? [path[0].latitude!, path[0].longitude!]
      : [24.9342, 67.0985];
  const colored = speedSegments(path);
  const visibleIncidents = incidents.filter(i => activeKinds.has(i.kind));
  const visibleSegs = slowSegments.filter(s => activeKinds.has(s.kind));

  return (
    <MapContainer
      center={center}
      zoom={14}
      className="session-map"
      scrollWheelZoom>
      <TileLayer attribution={OSM_ATTRIBUTION} url={OSM_TILE} />
      <FitBounds path={path} />
      <PanToSelected selected={selected} />
      {colored.map((seg, i) => (
        <Polyline
          key={`spd-${i}`}
          positions={seg.positions}
          pathOptions={{
            color: seg.color,
            weight: 7,
            opacity: 0.92,
            lineJoin: 'round',
            lineCap: 'round',
          }}
        />
      ))}
      {visibleSegs.map(seg => (
        <Polyline
          key={seg.id}
          positions={seg.positions}
          pathOptions={{
            color: INCIDENT_META[seg.kind].color,
            weight: seg.kind === 'possible_work_zone' ? 14 : 12,
            opacity: 0.32,
            lineCap: 'round',
          }}
        />
      ))}
      {start && (
        <Marker
          position={[start.latitude!, start.longitude!]}
          icon={divIcon('map-pin-start', 'S')}
          eventHandlers={{click: () => onSelectSample(start)}}
        />
      )}
      {end && end !== start && (
        <Marker
          position={[end.latitude!, end.longitude!]}
          icon={divIcon('map-pin-end', 'E')}
          eventHandlers={{click: () => onSelectSample(end)}}
        />
      )}
      {visibleIncidents.map(inc => (
        <Marker
          key={inc.id}
          position={[inc.latitude, inc.longitude]}
          icon={incidentIcon(inc, inc.id === selectedIncidentId)}
          zIndexOffset={inc.id === selectedIncidentId ? 600 : 400}
          eventHandlers={{click: () => onSelectIncident(inc)}}>
          <Popup>
            <div className="inc-popup">
              <strong>{inc.title}</strong>
              <p>{inc.detail}</p>
              <p className="inc-popup-meta">
                {inc.reportCount} phone{inc.reportCount === 1 ? '' : 's'} ·{' '}
                {inc.severity} · {(inc.confidence * 100).toFixed(0)}% conf.
              </p>
            </div>
          </Popup>
        </Marker>
      ))}
      {selected &&
        typeof selected.latitude === 'number' &&
        typeof selected.longitude === 'number' && (
          <CircleMarker
            center={[selected.latitude, selected.longitude]}
            radius={9}
            pathOptions={{
              color: '#60a5fa',
              fillColor: '#3b82f6',
              fillOpacity: 0.9,
              weight: 2,
            }}
          />
        )}
    </MapContainer>
  );
}
