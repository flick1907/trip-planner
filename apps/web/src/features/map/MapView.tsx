import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

// MAPS doc §Frontend map architecture: MapLibre wrapper, no business logic.
export const MAPTILER_KEY = import.meta.env.VITE_MAPTILER_KEY as string | undefined;
const STYLE = (key: string) => `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`;

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  label: string; // accessible name
  render: (selected: boolean) => ReactNode;
};

/** A route line: road geometry, or a dashed straight line when unrouted. Colour must be a hex/rgb literal. */
export type MapLine = {
  id: string;
  coords: [number, number][];
  color: string;
  dashed?: boolean;
  dim?: boolean;
};

type Props = {
  markers: MapMarker[];
  lines?: MapLine[];
  /** Change it to re-frame the map around the current markers (e.g. a new day or layer). */
  fitKey?: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMapClick?: (lngLat: { lat: number; lng: number }) => void;
  onMove?: (center: { lat: number; lng: number }) => void;
  crosshair?: boolean;
  className?: string;
  onUnavailable?: () => void;
};

type Entry = { marker: maplibregl.Marker; root: Root; el: HTMLButtonElement; data: MapMarker };

export function MapView({
  markers,
  lines,
  fitKey,
  selectedId,
  onSelect,
  onMapClick,
  onMove,
  crosshair,
  className,
  onUnavailable,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const entries = useRef(new Map<string, Entry>());
  const handlers = useRef({ onSelect, onMapClick, onMove, onUnavailable });
  useEffect(() => {
    handlers.current = { onSelect, onMapClick, onMove, onUnavailable };
  });
  const [ready, setReady] = useState(false);
  const fitted = useRef<string | null>(null);

  useEffect(() => {
    if (!container.current || !MAPTILER_KEY) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: STYLE(MAPTILER_KEY),
      center: [10, 45],
      zoom: 3,
      attributionControl: { compact: true },
      cooperativeGestures: false,
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('load', () => setReady(true));
    m.on('click', (e) => handlers.current.onMapClick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    m.on('moveend', () => {
      const c = m.getCenter();
      handlers.current.onMove?.({ lat: c.lat, lng: c.lng });
    });
    let failed = 0;
    m.on('error', () => {
      // Repeated tile/style failures → tell the page to show the list-only fallback.
      if (++failed === 3) handlers.current.onUnavailable?.();
    });
    // Container size changes with layout (sticky panel, breakpoints): keep the canvas filling it.
    const ro = new ResizeObserver(() => m.resize());
    ro.observe(container.current);
    map.current = m;
    const all = entries.current;
    return () => {
      all.forEach((e) => setTimeout(() => e.root.unmount()));
      all.clear();
      ro.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);

  // Sync markers (add / update / remove) without recreating the map.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const seen = new Set<string>();
    for (const data of markers) {
      seen.add(data.id);
      let e = entries.current.get(data.id);
      if (!e) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'rv-marker';
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          handlers.current.onSelect(data.id);
        });
        const root = createRoot(el);
        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([data.lng, data.lat])
          .addTo(m);
        e = { marker, root, el, data };
        entries.current.set(data.id, e);
      }
      e.data = data;
      e.marker.setLngLat([data.lng, data.lat]);
      e.el.setAttribute('aria-label', data.label);
      e.el.setAttribute('aria-pressed', String(data.id === selectedId));
      e.el.style.zIndex = data.id === selectedId ? '2' : '1';
      e.root.render(data.render(data.id === selectedId));
    }
    for (const [id, e] of entries.current)
      if (!seen.has(id)) {
        e.marker.remove();
        setTimeout(() => e.root.unmount());
        entries.current.delete(id);
      }
    // First time we have places: frame them all.
    if (fitted.current !== (fitKey ?? '') && markers.length > 0 && ready) {
      const first = fitted.current === null;
      fitted.current = fitKey ?? '';
      const duration =
        first || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
      if (markers.length === 1)
        m.easeTo({ center: [markers[0]!.lng, markers[0]!.lat], zoom: 11, duration });
      else {
        const b = new maplibregl.LngLatBounds();
        markers.forEach((p) => b.extend([p.lng, p.lat]));
        m.fitBounds(b, { padding: 80, maxZoom: 12, duration });
      }
    }
  }, [markers, selectedId, ready, fitKey]);

  // Route lines as one GeoJSON source: soft casing, coloured line, and an animated "flow" dash on top.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const data: Parameters<maplibregl.GeoJSONSource['setData']>[0] = {
      type: 'FeatureCollection',
      features: (lines ?? [])
        .filter((l) => l.coords.length > 1)
        .map((l) => ({
          type: 'Feature',
          properties: { id: l.id, color: l.color, dashed: !!l.dashed, opacity: l.dim ? 0.25 : 1 },
          geometry: { type: 'LineString', coordinates: l.coords },
        })),
    };
    const src = m.getSource('rv-lines') as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(data);
    else {
      m.addSource('rv-lines', { type: 'geojson', data });
      const solid: maplibregl.FilterSpecification = ['==', ['get', 'dashed'], false];
      m.addLayer({
        id: 'rv-lines-casing',
        type: 'line',
        source: 'rv-lines',
        filter: solid,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 9,
          'line-opacity': ['*', 0.9, ['get', 'opacity']],
        },
      });
      m.addLayer({
        id: 'rv-lines-main',
        type: 'line',
        source: 'rv-lines',
        filter: solid,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 5,
          'line-opacity': ['get', 'opacity'],
        },
      });
      m.addLayer({
        id: 'rv-lines-flow',
        type: 'line',
        source: 'rv-lines',
        filter: solid,
        paint: {
          'line-color': '#ffffff',
          'line-width': 2,
          'line-opacity': ['*', 0.85, ['get', 'opacity']],
          'line-dasharray': [0, 4, 3],
        },
      });
      m.addLayer({
        id: 'rv-lines-dashed',
        type: 'line',
        source: 'rv-lines',
        filter: ['==', ['get', 'dashed'], true],
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3,
          'line-opacity': ['get', 'opacity'],
          'line-dasharray': [1.5, 2],
        },
      });
    }
  }, [lines, ready]);

  // Ant-path animation of the flow layer (skipped under reduced motion).
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const steps: number[][] = [
      [0, 4, 3],
      [0.5, 4, 2.5],
      [1, 4, 2],
      [1.5, 4, 1.5],
      [2, 4, 1],
      [2.5, 4, 0.5],
      [3, 4, 0],
      [0, 0.5, 3, 3.5],
      [0, 1, 3, 3],
      [0, 1.5, 3, 2.5],
      [0, 2, 3, 2],
      [0, 2.5, 3, 1.5],
      [0, 3, 3, 1],
      [0, 3.5, 3, 0.5],
    ];
    let i = 0;
    const t = setInterval(() => {
      if (m.getLayer('rv-lines-flow'))
        m.setPaintProperty('rv-lines-flow', 'line-dasharray', steps[(i = (i + 1) % steps.length)]);
    }, 70);
    return () => clearInterval(t);
  }, [ready]);

  // Fly to the selection.
  useEffect(() => {
    const e = selectedId ? entries.current.get(selectedId) : null;
    if (e && map.current) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      map.current.easeTo({
        center: e.marker.getLngLat(),
        zoom: Math.max(map.current.getZoom(), 11),
        duration: reduce ? 0 : 600,
      });
    }
  }, [selectedId]);

  useEffect(() => {
    map.current?.getCanvas().style.setProperty('cursor', crosshair ? 'crosshair' : '');
  }, [crosshair]);

  if (!MAPTILER_KEY)
    return (
      <div
        className={`grid place-items-center bg-bg-subtle p-6 text-center text-text-muted ${className ?? ''}`}
      >
        Map unavailable: no map key configured. The list still works.
      </div>
    );
  return (
    <div
      ref={container}
      className={className}
      role="region"
      aria-label="Map (supplementary — every place is also in the list)"
    />
  );
}
