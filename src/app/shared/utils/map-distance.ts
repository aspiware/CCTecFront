import type { Coordinate } from '@nativescript/google-maps';

export function distanceInFeet(start: Coordinate, end: Coordinate): number {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadiusMeters = 6371000;
  const deltaLat = toRadians(end.lat - start.lat);
  const deltaLng = toRadians(end.lng - start.lng);
  const originLat = toRadians(start.lat);
  const targetLat = toRadians(end.lat);

  const a = Math.min(1,
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(originLat) * Math.cos(targetLat) * Math.sin(deltaLng / 2) ** 2
  );
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusMeters * c * 3.28084;
}
