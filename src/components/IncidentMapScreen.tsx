import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { PoliceStation, PublicMapIncident } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface IncidentMapScreenProps {
  incidents: PublicMapIncident[];
  stations: PoliceStation[];
  onBack: () => void;
  initialFocusDistrict?: string;
}

type MapPinFilter = 'all' | 'braquage' | 'accident' | 'incident' | 'poste';
type BaseLayerMode = 'satellite' | 'plan';

interface ComputedPin {
  id: string;
  kind: 'braquage' | 'accident' | 'incident' | 'poste';
  label: string;
  subtitle: string;
  district: string;
  description: string;
  lat: number;
  lng: number;
}

const COMMUNE_COORDS: Record<string, [number, number]> = {
  bandalungwa: [-4.3496, 15.2768],
  barumbu: [-4.3168, 15.3204],
  bumbu: [-4.3765, 15.2912],
  gombe: [-4.3042, 15.3016],
  kalamu: [-4.3418, 15.3054],
  kasa: [-4.3411, 15.2943],
  kimbanseke: [-4.4552, 15.4241],
  kinshasa: [-4.3245, 15.3058],
  kinsenso: [-4.3958, 15.3442],
  kintambo: [-4.3266, 15.2724],
  lemba: [-4.3976, 15.3282],
  limete: [-4.3534, 15.3416],
  lingwala: [-4.3268, 15.2966],
  makala: [-4.3768, 15.3078],
  maluku: [-4.0512, 15.5521],
  masina: [-4.3834, 15.3982],
  matete: [-4.3871, 15.3474],
  mont: [-4.4215, 15.2964],
  ndjili: [-4.3974, 15.3782],
  ngaba: [-4.3794, 15.3198],
  ngaliema: [-4.3412, 15.2494],
  ngiri: [-4.3612, 15.2934],
  nsele: [-4.1558, 15.4758],
  selembao: [-4.3812, 15.2784],
};

function resolveCoords(
  lat?: number,
  lng?: number,
  district?: string,
  idx = 0
): { lat: number; lng: number } {
  if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    return { lat, lng };
  }
  const text = (district || '').toLowerCase();
  for (const [key, coords] of Object.entries(COMMUNE_COORDS)) {
    if (text.includes(key)) {
      const offset = (idx % 5) * 0.0012;
      return { lat: coords[0] + offset, lng: coords[1] + offset };
    }
  }
  return {
    lat: -4.325 + (idx % 4) * 0.008,
    lng: 15.308 + (idx % 4) * 0.008,
  };
}

function classifyIncident(category: string): 'braquage' | 'accident' | 'incident' {
  const c = category.toLowerCase();
  if (c.includes('braquage') || c.includes('vol') || c.includes('sos')) return 'braquage';
  if (c.includes('accident')) return 'accident';
  return 'incident';
}

const MAP_FILTERS: { id: MapPinFilter; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'braquage', label: 'Braquage / SOS' },
  { id: 'accident', label: 'Accident' },
  { id: 'incident', label: 'Incident' },
  { id: 'poste', label: 'Postes de police' },
];

export const IncidentMapScreen: React.FC<IncidentMapScreenProps> = ({
  incidents,
  stations,
  onBack,
  initialFocusDistrict,
}) => {
  const [filter, setFilter] = useState<MapPinFilter>('all');
  const [layerMode, setLayerMode] = useState<BaseLayerMode>('satellite');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);

  const allPins = useMemo<ComputedPin[]>(() => {
    const incPins: ComputedPin[] = incidents.map((inc, idx) => {
      const coords = resolveCoords(inc.latitude, inc.longitude, inc.location, idx);
      return {
        id: inc.id,
        kind: classifyIncident(inc.category),
        label: inc.category,
        subtitle: `${inc.timestamp} · ${inc.status}`,
        district: inc.location,
        description: `Signalement ${inc.reference} confirmé par la police.`,
        lat: coords.lat,
        lng: coords.lng,
      };
    });

    const stPins: ComputedPin[] = stations.map((st, idx) => {
      const coords = resolveCoords(st.latitude, st.longitude, st.commune, idx);
      return {
        id: st.id,
        kind: 'poste',
        label: st.name,
        subtitle: st.hours,
        district: st.commune,
        description: `${st.address} · Tél : ${st.phone}`,
        lat: coords.lat,
        lng: coords.lng,
      };
    });

    return [...incPins, ...stPins];
  }, [incidents, stations]);

  const [selectedPinId, setSelectedPinId] = useState<string | null>(() => {
    if (initialFocusDistrict) {
      const found = allPins.find((p) =>
        p.district.toLowerCase().includes(initialFocusDistrict.toLowerCase())
      );
      if (found) return found.id;
    }
    return allPins[0]?.id || null;
  });

  const visiblePins = useMemo(
    () =>
      allPins.filter((pin) => {
        if (filter === 'all') return true;
        return pin.kind === filter;
      }),
    [allPins, filter]
  );

  const selectedPin = allPins.find((p) => p.id === selectedPinId) || null;

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const initialCenter: [number, number] = selectedPin
      ? [selectedPin.lat, selectedPin.lng]
      : [-4.3317, 15.3139];

    const map = L.map(container, {
      center: initialCenter,
      zoom: initialFocusDistrict ? 14 : 12,
      zoomControl: false,
    });

    L.control.zoom({ position: 'topleft' }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = markersGroup;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      baseLayerRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  // Switch between Vue réelle (satellite) and Plan (street map)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      baseLayerRef.current.remove();
    }

    const tileUrl =
      layerMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const attribution =
      layerMode === 'satellite'
        ? 'Images &copy; Esri, Maxar'
        : '&copy; OpenStreetMap';

    baseLayerRef.current = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
    }).addTo(map);
  }, [layerMode]);

  // Fly to focused district when provided
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !initialFocusDistrict) return;
    const match = allPins.find((p) =>
      p.district.toLowerCase().includes(initialFocusDistrict.toLowerCase())
    );
    if (match) {
      setSelectedPinId(match.id);
      map.flyTo([match.lat, match.lng], 15, { duration: 0.7 });
    }
  }, [initialFocusDistrict, allPins]);

  // Render pins on Leaflet layer
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    visiblePins.forEach((pin) => {
      const isSelected = selectedPin?.id === pin.id;
      const color =
        pin.kind === 'braquage'
          ? '#D32F2F'
          : pin.kind === 'accident'
          ? '#0D47A1'
          : pin.kind === 'incident'
          ? '#ED6C02'
          : '#1B5E20';
      const symbol =
        pin.kind === 'braquage'
          ? '!'
          : pin.kind === 'accident'
          ? 'A'
          : pin.kind === 'incident'
          ? 'i'
          : 'P';

      const icon = L.divIcon({
        className: 'pnc-map-marker',
        html: `<div style="width:${isSelected ? 36 : 30}px;height:${isSelected ? 36 : 30}px;border-radius:9999px;background:${color};color:#ffffff;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;font-family:sans-serif;cursor:pointer;">${symbol}</div>`,
        iconSize: [isSelected ? 36 : 30, isSelected ? 36 : 30],
        iconAnchor: [isSelected ? 18 : 15, isSelected ? 18 : 15],
      });

      const marker = L.marker([pin.lat, pin.lng], { icon });
      marker.on('click', () => {
        setSelectedPinId(pin.id);
        mapInstanceRef.current?.panTo([pin.lat, pin.lng]);
      });
      marker.addTo(group);
    });
  }, [visiblePins, selectedPin?.id]);

  // Render user GPS marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userCoords) {
      userMarkerRef.current = L.circleMarker([userCoords.lat, userCoords.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: '#1976D2',
        fillOpacity: 1,
      }).addTo(map);
    }
  }, [userCoords]);

  const handleLocateMe = () => {
    if (!('geolocation' in navigator)) {
      setGeoError("Votre appareil ne permet pas de trouver votre position.");
      return;
    }
    setGeoError('');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(coords);
        mapInstanceRef.current?.flyTo([coords.lat, coords.lng], 15, { duration: 0.8 });
        setLocating(false);
      },
      () => {
        setGeoError("Impossible d'obtenir votre position. Vérifiez votre GPS.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen lg:min-h-[calc(100vh-2rem)]">
      <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 lg:px-6 pt-5 pb-3 border-b border-light-outline-variant dark:border-dark-outline-variant z-20">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Retour"
              onClick={onBack}
              className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
            >
              <MaterialIcon name="arrow_back_ios_new" className="text-[20px]" />
            </button>
            <h1 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
              Carte de sécurité
            </h1>
          </div>

          <div className="flex items-center rounded-full bg-light-surface-container dark:bg-dark-surface-container p-0.5 border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              onClick={() => setLayerMode('satellite')}
              className={`px-3 py-1 rounded-full font-label text-xs font-semibold transition-colors ${
                layerMode === 'satellite'
                  ? 'bg-light-primary-container text-light-on-primary-container'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              Vue réelle
            </button>
            <button
              type="button"
              onClick={() => setLayerMode('plan')}
              className={`px-3 py-1 rounded-full font-label text-xs font-semibold transition-colors ${
                layerMode === 'plan'
                  ? 'bg-light-primary-container text-light-on-primary-container'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              Plan
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtrer la carte">
          {MAP_FILTERS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full font-label text-xs font-semibold shrink-0 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-light-primary-container text-light-on-primary-container'
                    : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="relative flex-1 min-h-[540px] h-[620px] lg:h-[calc(100vh-11rem)] lg:rounded-b-xl overflow-hidden bg-light-surface-container border-x border-b border-light-outline-variant/40">
        <div
          ref={mapContainerRef}
          className="w-full h-full z-0"
          aria-label="Carte réelle de Kinshasa"
        />

        {visiblePins.length === 0 && (
          <div className="absolute top-4 inset-x-4 max-w-md mx-auto bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant rounded-md px-4 py-3 shadow-md z-[400] text-center">
            <p className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Aucun point trouvé dans cette catégorie.
            </p>
          </div>
        )}

        {geoError && (
          <div className="absolute top-16 inset-x-4 max-w-md mx-auto bg-sos-container text-on-sos-container rounded-md px-3 py-2 shadow z-[400] text-xs font-medium text-center">
            {geoError}
          </div>
        )}

        {selectedPin && (
          <div className="absolute top-4 right-4 left-14 sm:left-auto sm:w-72 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant rounded-md px-3.5 py-3 shadow-lg flex flex-col gap-1 z-[400]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  {selectedPin.label}
                </span>
                <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {selectedPin.subtitle} · {selectedPin.district}
                </span>
              </div>
              <button
                type="button"
                aria-label="Fermer la fiche"
                onClick={() => setSelectedPinId(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low"
              >
                <MaterialIcon name="close" className="text-[16px]" />
              </button>
            </div>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {selectedPin.description}
            </p>
          </div>
        )}

        <aside
          aria-label="Légende"
          className="absolute bottom-5 left-4 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3 shadow-md flex flex-col gap-2 min-w-[156px] z-[400]"
        >
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-sos-red shrink-0" />
            <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Braquage / SOS
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-light-primary-container shrink-0" />
            <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Accident
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-warning shrink-0" />
            <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Incident
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-success shrink-0" />
            <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Poste de police
            </span>
          </div>
        </aside>

        <button
          type="button"
          aria-label="Trouver ma position"
          onClick={handleLocateMe}
          disabled={locating}
          className={`absolute bottom-5 right-4 w-11 h-11 rounded-full border shadow-md flex items-center justify-center z-[400] transition-colors ${
            userCoords
              ? 'bg-light-primary-container text-white border-light-primary'
              : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary border-light-outline-variant'
          }`}
        >
          <MaterialIcon name="my_location" className="text-[22px]" />
        </button>
      </main>
    </div>
  );
};
