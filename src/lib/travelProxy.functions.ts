import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

const OSM_HEADERS = {
  Accept: "application/json",
  "User-Agent": "MemoryBond-Companion/1.0 (senior-care-navigation)",
};

async function serverFetchJson(url: string, timeoutMs = 7000): Promise<JsonValue | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: OSM_HEADERS, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as JsonValue;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const proxyLocationSearchFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      queries: z.array(z.string().min(1).max(160)).min(1).max(3),
      biasLat: z.number().optional(),
      biasLng: z.number().optional(),
    })
  )
  .handler(async ({ data }) => {
    const primary = data.queries[0]!;
    const hasBias = typeof data.biasLat === "number" && typeof data.biasLng === "number";

    for (const q of data.queries) {
      let photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10`;
      if (hasBias) {
        photonUrl += `&lat=${data.biasLat!.toFixed(4)}&lon=${data.biasLng!.toFixed(4)}&location_bias_scale=0.3`;
      }
      const photonData = (await serverFetchJson(photonUrl, 6500)) as { features?: JsonValue[] } | null;
      const photonFeatures: JsonValue[] = Array.isArray(photonData?.features) ? photonData.features : [];

      let nominatimItems: JsonValue[] = [];
      if (photonFeatures.length < 4) {
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=10&addressdetails=1`;
        const nomData = await serverFetchJson(nomUrl, 6500);
        if (Array.isArray(nomData)) nominatimItems = nomData;
      }

      if (photonFeatures.length > 0 || nominatimItems.length > 0) {
        return {
          ok: true,
          matchedQuery: q,
          photonFeatures,
          nominatimItems,
          meteoResults: [] as JsonValue[],
        };
      }
    }

    const meteoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(primary)}&count=10&language=en&format=json`;
    const meteoData = (await serverFetchJson(meteoUrl, 6000)) as { results?: JsonValue[] } | null;
    const meteoResults: JsonValue[] = Array.isArray(meteoData?.results) ? meteoData.results : [];

    return {
      ok: meteoData !== null,
      matchedQuery: primary,
      photonFeatures: [] as JsonValue[],
      nominatimItems: [] as JsonValue[],
      meteoResults,
    };
  });

export const proxyNearbyServicesFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      query: z.string().min(1).max(100),
      lat: z.number(),
      lng: z.number(),
    })
  )
  .handler(async ({ data }) => {
    const { query, lat, lng } = data;
    const delta = 0.22;
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      query
    )}&bounded=1&viewbox=${lng - delta},${lat + delta},${lng + delta},${lat - delta}&limit=25&addressdetails=1&extratags=1`;

    const nomData = await serverFetchJson(nomUrl, 7000);
    const nominatimItems: JsonValue[] = Array.isArray(nomData) ? nomData : [];

    let photonFeatures: JsonValue[] = [];
    if (nominatimItems.length < 3) {
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
        query
      )}&lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}&location_bias_scale=0.05&limit=20`;
      const pData = (await serverFetchJson(photonUrl, 6500)) as { features?: JsonValue[] } | null;
      if (Array.isArray(pData?.features)) photonFeatures = pData.features;
    }

    return {
      ok: nomData !== null || photonFeatures.length > 0,
      nominatimItems,
      photonFeatures,
    };
  });

export const proxyWeatherFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ lat: z.number(), lng: z.number() }))
  .handler(async ({ data }) => {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${data.lat.toFixed(
      4
    )}&longitude=${data.lng.toFixed(
      4
    )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m,wind_direction_10m,visibility&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=auto`;
    const json = await serverFetchJson(url, 6500);
    return { ok: json !== null, data: json };
  });

export const proxyRouteFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      originLat: z.number(),
      originLng: z.number(),
      destLat: z.number(),
      destLng: z.number(),
    })
  )
  .handler(async ({ data }) => {
    const url = `https://router.project-osrm.org/route/v1/driving/${data.originLng},${data.originLat};${data.destLng},${data.destLat}?overview=full&geometries=geojson&steps=true&alternatives=true`;
    const json = await serverFetchJson(url, 8000);
    return { ok: json !== null, data: json };
  });

export const proxyReverseGeocodeFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ lat: z.number(), lng: z.number() }))
  .handler(async ({ data }) => {
    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${data.lat}&lon=${data.lng}&addressdetails=1`;
    const nom = await serverFetchJson(nomUrl, 6000);
    if (nom) return { ok: true, nominatimItem: nom, photonFeature: null as JsonValue | null };

    const photonUrl = `https://photon.komoot.io/reverse?lat=${data.lat}&lon=${data.lng}`;
    const pData = (await serverFetchJson(photonUrl, 6000)) as { features?: JsonValue[] } | null;
    const first: JsonValue | null = Array.isArray(pData?.features) ? pData.features[0] || null : null;
    return { ok: first !== null, nominatimItem: null as JsonValue | null, photonFeature: first };
  });
