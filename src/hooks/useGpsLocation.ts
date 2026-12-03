import * as Location from "expo-location";
import { useCallback, useState } from "react";

export interface GpsAddressResult {
  addressLine: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  formattedAddress?: string;
  coords?: {
    latitude: number;
    longitude: number;
  };
}

export function useGpsLocation() {
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationSuccess, setLocationSuccess] = useState(false);

  const fetchAddressFromGps = useCallback(async (): Promise<GpsAddressResult | null> => {
    setIsLocating(true);
    setLocationError(null);
    setLocationSuccess(false);

    try {
      // 1. Request foreground permissions
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocationError(
          "Location permission was denied. You can enter your address manually."
        );
        return null;
      }

      // 2. Fast check: recent cached position (< 10 minutes)
      let pos = await Location.getLastKnownPositionAsync({});
      const isFresh =
        pos &&
        pos.timestamp &&
        Date.now() - pos.timestamp < 10 * 60 * 1000;

      if (!isFresh) {
        // Query live GPS coordinates with balanced accuracy for speed and precision
        pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      }

      if (!pos || !pos.coords) {
        setLocationError("Unable to acquire GPS coordinates from device.");
        return null;
      }

      const { latitude, longitude } = pos.coords;

      // 3. Reverse geocode coordinates to street address
      const addresses = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (!addresses || addresses.length === 0) {
        setLocationError(
          "No street address could be resolved for your coordinates."
        );
        return null;
      }

      const item = addresses[0];

      // Format clean street / premise address
      const streetParts = [
        item.name && item.name !== item.streetNumber && item.name !== item.street
          ? item.name
          : null,
        item.streetNumber ? `#${item.streetNumber}` : null,
        item.street || null,
        item.district || null,
      ].filter(Boolean);

      const addressLine =
        streetParts.length > 0
          ? streetParts.join(", ")
          : item.formattedAddress || item.subregion || item.city || "";

      const landmark =
        item.district && item.district !== item.city
          ? item.district
          : item.name || "";
      const city = item.city || item.subregion || item.district || "";
      const state = item.region || "";
      const pincode = item.postalCode || "";

      setLocationSuccess(true);
      return {
        addressLine,
        landmark,
        city,
        state,
        pincode,
        formattedAddress: item.formattedAddress || undefined,
        coords: { latitude, longitude },
      };
    } catch (err: any) {
      console.warn("GPS reverse-geocode notice:", err);
      setLocationError(
        err?.message || "Failed to auto-detect location via GPS."
      );
      return null;
    } finally {
      setIsLocating(false);
    }
  }, []);

  return {
    isLocating,
    locationError,
    locationSuccess,
    fetchAddressFromGps,
  };
}
