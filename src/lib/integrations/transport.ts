import { calculateHaversineKm } from "./maps";

export type TransportProvider = "manual_dispatch" | "uber_partner" | "rapido_partner";

export function getTransportProviderStatus() {
  const uberConfigured = Boolean(
    process.env.UBER_CLIENT_ID?.trim() && process.env.UBER_CLIENT_SECRET?.trim()
  );
  const rapidoConfigured = Boolean(process.env.RAPIDO_API_KEY?.trim());
  return {
    uber: {
      configured: uberConfigured,
      status: uberConfigured ? "active" : "not_yet_active",
      note: uberConfigured
        ? "Uber partner credentials detected."
        : "Uber commercial API credentials not yet configured; using manual coordinator dispatch.",
    },
    rapido: {
      configured: rapidoConfigured,
      status: rapidoConfigured ? "active" : "not_yet_active",
      note: rapidoConfigured
        ? "Rapido partner API key detected."
        : "Rapido commercial API key not yet configured; using manual coordinator dispatch.",
    },
    manual_dispatch: {
      configured: true,
      status: "active",
      note: "Site-visit transportation desk coordinates verified pickups without fabricated live cab telemetry.",
    },
  };
}

export function estimateDistanceIfSupported(params: {
  pickupLatitude?: number | null;
  pickupLongitude?: number | null;
  propertyLatitude: number;
  propertyLongitude: number;
}): number | null {
  if (
    typeof params.pickupLatitude === "number" &&
    typeof params.pickupLongitude === "number" &&
    Number.isFinite(params.pickupLatitude) &&
    Number.isFinite(params.pickupLongitude)
  ) {
    return calculateHaversineKm(
      params.pickupLatitude,
      params.pickupLongitude,
      params.propertyLatitude,
      params.propertyLongitude
    );
  }
  return null;
}
