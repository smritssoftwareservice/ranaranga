export function isGoogleMapsConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ||
      process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()
  );
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function calculateHaversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Privacy guard: never expose exact street address unless the owner explicitly
 * authorized public display OR the viewer has an active confirmed reservation.
 */
export function sanitizePropertyAddress(input: {
  showExactAddress: boolean;
  exactAddress: string | null;
  localityName: string;
  cityName: string;
  viewerHasConfirmedBooking?: boolean;
}): { displayAddress: string; exactAddressAuthorized: boolean } {
  const authorized = Boolean(input.showExactAddress || input.viewerHasConfirmedBooking);
  if (authorized && input.exactAddress) {
    return { displayAddress: input.exactAddress, exactAddressAuthorized: true };
  }
  return {
    displayAddress: `${input.localityName}, ${input.cityName} (Exact address shared after booking confirmation or owner authorization)`,
    exactAddressAuthorized: false,
  };
}
