import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { tokens } from '../theme/tokens';

interface ProviderDestinationMapProps {
  customerLat: number;
  customerLng: number;
  customerAddressLabel?: string;
  providerLat?: number;
  providerLng?: number;
  height?: string;
}

const createCustomerPinIcon = () => {
  return L.divIcon({
    className: 'custom-customer-pin-icon',
    html: `
      <div style="
        width: 34px;
        height: 34px;
        background-color: #b91c1c;
        border: 3px solid #ffffff;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          width: 10px;
          height: 10px;
          background-color: #ffffff;
          border-radius: 50%;
          transform: rotate(45deg);
        "></div>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
  });
};

const createProviderPinIcon = () => {
  return L.divIcon({
    className: 'custom-provider-pin-icon',
    html: `
      <div style="
        width: 34px;
        height: 34px;
        background-color: #15803d;
        border: 3px solid #ffffff;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          width: 10px;
          height: 10px;
          background-color: #ffffff;
          border-radius: 50%;
          transform: rotate(45deg);
        "></div>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
  });
};

export const ProviderDestinationMap: React.FC<ProviderDestinationMapProps> = ({
  customerLat,
  customerLng,
  customerAddressLabel = 'Customer Destination',
  providerLat,
  providerLng,
  height = '260px',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [customerLat, customerLng],
        zoom: 15,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;

    map.eachLayer((layer) => {
      if (layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });

    const customerMarker = L.marker([customerLat, customerLng], {
      icon: createCustomerPinIcon(),
    }).addTo(map);

    customerMarker.bindPopup(`<strong>${customerAddressLabel}</strong>`).openPopup();

    if (providerLat !== undefined && providerLng !== undefined) {
      const providerMarker = L.marker([providerLat, providerLng], {
        icon: createProviderPinIcon(),
      }).addTo(map);

      providerMarker.bindPopup('<strong>Your location</strong>');

      const bounds = L.latLngBounds([customerLat, customerLng], [providerLat, providerLng]);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
    } else {
      map.setView([customerLat, customerLng], 15);
    }
  }, [customerLat, customerLng, customerAddressLabel, providerLat, providerLng]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        borderRadius: tokens.radius.lg,
        overflow: 'hidden',
        border: `1px solid ${tokens.colors.border}`,
        boxShadow: tokens.shadow.xs,
      }}
    >
      <div ref={mapContainerRef} style={{ width: '100%', height }} />
      <div
        style={{
          position: 'absolute',
          bottom: tokens.spacing[2],
          right: tokens.spacing[2],
          backgroundColor: tokens.colors.brandDark,
          color: tokens.colors.textInverse,
          padding: `${tokens.spacing[1]} ${tokens.spacing[3]}`,
          borderRadius: tokens.radius.sm,
          fontSize: tokens.fontSize.xs,
          fontWeight: 700,
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          gap: tokens.spacing[3],
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
          <span style={{ width: '8px', height: '8px', borderRadius: tokens.radius.full, backgroundColor: '#ef4444' }} />
          Patient
        </span>
        {providerLat !== undefined && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
            <span style={{ width: '8px', height: '8px', borderRadius: tokens.radius.full, backgroundColor: '#22c55e' }} />
            You
          </span>
        )}
      </div>
    </div>
  );
};
