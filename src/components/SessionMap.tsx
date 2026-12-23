import L from 'leaflet';
import {useEffect} from 'react';
import {MapContainer, Marker, Polyline, TileLayer, useMap} from 'react-leaflet';
import type {SampleRow} from '../types';

const OSM_TILE = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

type Props = {
  path: SampleRow[];
  selected: SampleRow | null;
  onSelect: (row: SampleRow) => void;
};

function divIcon(className: string, label: string) {
  return L.divIcon({
    className: 'leaflet-custom-marker',
    html: `<span class="map-pin ${className}">${label}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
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
      paddingTopLeft: L.point(400, 48),
      paddingBottomRight: L.point(48, 48),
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

export function SessionMap({path, selected, onSelect}: Props) {
  const positions = path.map(
    p => [p.latitude!, p.longitude!] as L.LatLngTuple,
  );
  const start = path[0];
  const end = path[path.length - 1];
  const center: L.LatLngTuple =
    path.length > 0
      ? [path[0].latitude!, path[0].longitude!]
      : [24.9342, 67.0985];

  return (
    <MapContainer
      center={center}
      zoom={14}
      className="session-map"
      scrollWheelZoom>
      <TileLayer attribution={OSM_ATTRIBUTION} url={OSM_TILE} />
      <FitBounds path={path} />
      <PanToSelected selected={selected} />
      {positions.length > 1 && (
        <Polyline
          positions={positions}
          pathOptions={{color: '#3b82f6', weight: 6, opacity: 0.92}}
        />
      )}
      {start && (
        <Marker
          position={[start.latitude!, start.longitude!]}
          icon={divIcon('map-pin-start', 'S')}
          eventHandlers={{click: () => onSelect(start)}}
        />
      )}
      {end && end !== start && (
        <Marker
          position={[end.latitude!, end.longitude!]}
          icon={divIcon('map-pin-end', 'E')}
          eventHandlers={{click: () => onSelect(end)}}
        />
      )}
      {selected &&
        typeof selected.latitude === 'number' &&
        typeof selected.longitude === 'number' && (
          <Marker
            position={[selected.latitude, selected.longitude]}
            icon={divIcon('map-pin-active', '●')}
          />
        )}
    </MapContainer>
  );
}