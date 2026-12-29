import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarkerPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: 'store' | 'home' | 'rider' | 'pin';
}

interface LeafletMapProps {
  center: [number, number];
  zoom?: number;
  markers: MapMarkerPoint[];
  polyline?: [number, number][];
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
  autoFit?: boolean;
  className?: string;
}

function makeDivIcon(kind: MapMarkerPoint['kind'], label: string): L.DivIcon {
  const cfg =
    kind === 'store'
      ? { bg: '#0E0E0E', fg: '#FACC15', border: '#FACC15', symbol: 'S' }
      : kind === 'home'
        ? { bg: '#16A34A', fg: '#FFFFFF', border: '#FFFFFF', symbol: 'H' }
        : kind === 'rider'
          ? { bg: '#FACC15', fg: '#0E0E0E', border: '#0E0E0E', symbol: 'R' }
          : { bg: '#DC2626', fg: '#FFFFFF', border: '#FFFFFF', symbol: 'P' };

  return L.divIcon({
    className: 'tezthela-map-marker',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
      <div style="width:32px;height:32px;border-radius:999px;background:${cfg.bg};color:${cfg.fg};border:2.5px solid ${cfg.border};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,0.28);">${cfg.symbol}</div>
      <div style="margin-top:2px;background:rgba(14,14,14,0.88);color:#fff;font-size:10px;font-weight:600;padding:1px 6px;border-radius:6px;white-space:nowrap;">${label}</div>
    </div>`,
    iconSize: [32, 46],
    iconAnchor: [16, 16],
  });
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  center,
  zoom = 14,
  markers,
  polyline,
  onPickLocation,
  heightClass = 'h-64',
  autoFit = true,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userInteractedRef = useRef(false);
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
      attributionControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    // Fix 6B #3: Stop auto-fitting once user manually pans or zooms
    map.on('dragstart', () => {
      userInteractedRef.current = true;
    });
    map.on('zoomstart', (e) => {
      if ((e as unknown as { sourceTarget?: unknown }).sourceTarget) {
        // Ignore programmatic zoom when called inside fitBounds via flag
      }
    });
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onPickRef.current) {
        onPickRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    });

    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markers.forEach((m) => {
      const marker = L.marker([m.lat, m.lng], {
        icon: makeDivIcon(m.kind, m.label),
        draggable: m.kind === 'pin' && Boolean(onPickRef.current),
      });
      if (m.kind === 'pin' && onPickRef.current) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onPickRef.current?.(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
        });
      }
      marker.addTo(group);
    });

    if (polyline && polyline.length >= 2) {
      L.polyline(polyline, {
        color: '#EAB308',
        weight: 4,
        dashArray: '8 6',
        opacity: 0.95,
      }).addTo(group);
    }

    if (autoFit && !userInteractedRef.current && markers.length >= 2) {
      const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
      }
    } else if (autoFit && !userInteractedRef.current && markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], Math.max(map.getZoom(), 14));
    }
  }, [markers, polyline, autoFit]);

  return (
    <div
      className={`relative rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 ${heightClass} ${className}`}
    >
      <div ref={containerRef} className="w-full h-full" />
      {autoFit && markers.length >= 2 && (
        <button
          type="button"
          onClick={() => {
            userInteractedRef.current = false;
            const map = mapRef.current;
            if (!map) return;
            const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
            if (bounds.isValid()) {
              map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
            }
          }}
          className="absolute bottom-3 right-3 z-[400] px-2.5 py-1.5 rounded-lg bg-[#0E0E0E]/90 text-[#FACC15] text-xs font-medium shadow-md cursor-pointer hover:bg-black"
        >
          Fit route
        </button>
      )}
    </div>
  );
};
