import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";

interface FenceMapProps {
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number | null;
  /** When set, clicking the map drops the pin there (used by the site form). */
  onPick?: (latitude: number, longitude: number) => void;
  className?: string;
}

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/**
 * OpenStreetMap preview of a geofence: the allowed circle plus its centre pin. Leaflet (npm, no API key) with
 * the standard OSM tile server. The API's CSP whitelists https://*.tile.openstreetmap.org for img-src; tiles are
 * requested with referrerPolicy "origin" because OSM's tile policy rejects requests that carry no Referer at all.
 * Uses circle markers rather than image markers so no marker icon assets are needed.
 */
export function FenceMap({ latitude, longitude, radiusMeters, onPick, className = "h-64" }: FenceMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const pinRef = useRef<L.CircleMarker | null>(null);
  const onPickRef = useRef(onPick);
  const skipFitRef = useRef(false);
  const [tileFailed, setTileFailed] = useState(false);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView([20, 0], 2);
    const tiles = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      referrerPolicy: "origin",
    } as L.TileLayerOptions & { referrerPolicy: string });
    tiles.on("tileerror", () => setTileFailed(true));
    tiles.on("tileload", () => setTileFailed(false));
    tiles.addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (onPickRef.current) {
        skipFitRef.current = true;
        onPickRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    });
    mapRef.current = map;
    // The container may be laid out after mount (modal/tab) — recompute size once painted.
    const t = window.setTimeout(() => map.invalidateSize(), 50);
    return () => {
      window.clearTimeout(t);
      map.remove();
      mapRef.current = null;
      circleRef.current = null;
      pinRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    circleRef.current?.remove();
    pinRef.current?.remove();
    circleRef.current = null;
    pinRef.current = null;
    if (latitude === null || longitude === null) return;

    const center = L.latLng(latitude, longitude);
    pinRef.current = L.circleMarker(center, { radius: 6, color: "#0f766e", weight: 2, fillColor: "#0f766e", fillOpacity: 1 }).addTo(map);
    if (radiusMeters) {
      circleRef.current = L.circle(center, { radius: radiusMeters, color: "#0f766e", weight: 2, fillColor: "#0f766e", fillOpacity: 0.15 }).addTo(map);
    }
    if (skipFitRef.current) {
      skipFitRef.current = false;
      map.panTo(center, { animate: false });
    } else if (circleRef.current) {
      map.fitBounds(circleRef.current.getBounds(), { padding: [24, 24], animate: false, maxZoom: 19 });
    } else {
      map.setView(center, 17, { animate: false });
    }
  }, [latitude, longitude, radiusMeters]);

  return (
    <div className="relative">
      <div ref={containerRef} className={`${className} w-full overflow-hidden rounded-lg border border-border bg-canvas`} role="img" aria-label="Map preview of the geofence" />
      {latitude === null && (
        <p className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit max-w-[90%] rounded-lg bg-surface/90 px-3 py-1.5 text-xs text-ink-muted shadow-(--shadow-card)">
          {onPick ? "Click the map or enter coordinates to place the site." : "No location set."}
        </p>
      )}
      {tileFailed && (
        <p role="status" className="absolute inset-x-2 bottom-8 rounded-lg bg-warning-soft px-3 py-1.5 text-xs text-warning">
          Map tiles could not be loaded (offline or blocked). The circle is still positioned correctly.
        </p>
      )}
    </div>
  );
}
