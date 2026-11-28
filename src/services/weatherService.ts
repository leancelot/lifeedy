import { Capacitor } from '@capacitor/core';
import { getConfiguredAppServerUrl } from '../utils/appServerUrl';

export type WeatherIconKind =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'rain'
  | 'storm'
  | 'snow';

export interface WeatherLocationPreference {
  label: string;
  latitude: number;
  longitude: number;
  source: 'gps' | 'city' | 'default';
}

export interface WeatherHourlyPoint {
  time: string;
  hourLabel: string;
  temp: number;
  weatherCode: number;
  precipChance: number;
}

export interface DailyWeatherForecast {
  locationLabel: string;
  latitude: number;
  longitude: number;
  currentTemp: number;
  apparentTemp: number;
  tempMin: number;
  tempMax: number;
  weatherCode: number;
  isDay: boolean;
  precipitationChance: number;
  windSpeedKmh: number;
  hourlyToday: WeatherHourlyPoint[];
  fetchedAt: string;
}

export interface WeatherSearchPlace {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  label: string;
}

export const WEATHER_LOCATION_STORAGE_KEY = 'lifeedy_weather_location_v1';
export const WEATHER_CACHE_STORAGE_KEY = 'lifeedy_weather_cache_v1';
const WEATHER_CACHE_MAX_AGE_MS = 30 * 60 * 1000;

const TIMEZONE_DEFAULT_CITIES: Record<string, { label: string; latitude: number; longitude: number }> = {
  'America/Sao_Paulo': { label: 'São Paulo, SP', latitude: -23.5505, longitude: -46.6333 },
  'America/Rio_Branco': { label: 'Rio Branco, AC', latitude: -9.9754, longitude: -67.8249 },
  'America/Manaus': { label: 'Manaus, AM', latitude: -3.119, longitude: -60.0217 },
  'America/Cuiaba': { label: 'Cuiabá, MT', latitude: -15.6014, longitude: -56.0979 },
  'America/Belem': { label: 'Belém, PA', latitude: -1.4558, longitude: -48.4902 },
  'America/Fortaleza': { label: 'Fortaleza, CE', latitude: -3.7319, longitude: -38.5267 },
  'America/Recife': { label: 'Recife, PE', latitude: -8.0476, longitude: -34.877 },
  'America/Bahia': { label: 'Salvador, BA', latitude: -12.9714, longitude: -38.5014 },
  'America/Maceio': { label: 'Maceió, AL', latitude: -9.6658, longitude: -35.735 },
  'America/Araguaina': { label: 'Palmas, TO', latitude: -10.2491, longitude: -48.3243 },
};

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
    return null;
  } catch {
    return null;
  }
}

export function getWeatherPresentation(
  weatherCode: number,
  isDay = true
): { label: string; icon: WeatherIconKind } {
  const code = Number(weatherCode);
  if (code === 0) {
    return {
      label: isDay ? 'Céu limpo' : 'Noite limpa',
      icon: isDay ? 'clear-day' : 'clear-night',
    };
  }
  if (code === 1) {
    return {
      label: isDay ? 'Sol com poucas nuvens' : 'Poucas nuvens',
      icon: isDay ? 'partly-cloudy' : 'cloudy',
    };
  }
  if (code === 2) {
    return { label: 'Parcialmente nublado', icon: 'partly-cloudy' };
  }
  if (code === 3) {
    return { label: 'Nublado', icon: 'cloudy' };
  }
  if (code === 45 || code === 48) {
    return { label: 'Neblina', icon: 'fog' };
  }
  if (code >= 51 && code <= 57) {
    return { label: 'Garoa leve', icon: 'rain' };
  }
  if (code === 61 || code === 80) {
    return { label: 'Chuva leve', icon: 'rain' };
  }
  if (code === 63 || code === 81 || code === 66) {
    return { label: 'Chuva moderada', icon: 'rain' };
  }
  if (code === 65 || code === 67 || code === 82) {
    return { label: 'Chuva forte', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: 'Neve ou granizo', icon: 'snow' };
  }
  if (code >= 95 && code <= 99) {
    return { label: 'Tempestade', icon: 'storm' };
  }
  return { label: 'Tempo variável', icon: 'partly-cloudy' };
}

export function getDefaultWeatherLocation(): WeatherLocationPreference {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_DEFAULT_CITIES[tz]) {
      return {
        ...TIMEZONE_DEFAULT_CITIES[tz],
        source: 'default',
      };
    }
  } catch {
    // ignore Intl error
  }
  return {
    label: 'São Paulo, SP',
    latitude: -23.5505,
    longitude: -46.6333,
    source: 'default',
  };
}

export function loadSavedWeatherLocation(): WeatherLocationPreference {
  try {
    const raw = getSafeStorage()?.getItem(WEATHER_LOCATION_STORAGE_KEY);
    if (!raw) return getDefaultWeatherLocation();
    const parsed = JSON.parse(raw) as Partial<WeatherLocationPreference>;
    if (
      typeof parsed?.label === 'string' &&
      parsed.label.trim() &&
      typeof parsed?.latitude === 'number' &&
      Number.isFinite(parsed.latitude) &&
      typeof parsed?.longitude === 'number' &&
      Number.isFinite(parsed.longitude)
    ) {
      return {
        label: parsed.label.trim(),
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        source:
          parsed.source === 'gps' || parsed.source === 'city' ? parsed.source : 'default',
      };
    }
  } catch {
    // ignore malformed storage
  }
  return getDefaultWeatherLocation();
}

export function saveWeatherLocation(loc: WeatherLocationPreference): void {
  try {
    getSafeStorage()?.setItem(WEATHER_LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore quota errors
  }
}

export function loadCachedWeatherForecast(
  lat: number,
  lon: number,
  ignoreMaxAge = false
): DailyWeatherForecast | null {
  try {
    const raw = getSafeStorage()?.getItem(WEATHER_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyWeatherForecast;
    if (!parsed || typeof parsed.currentTemp !== 'number' || typeof parsed.fetchedAt !== 'string') {
      return null;
    }
    const closeLat = Math.abs(Number(parsed.latitude) - lat) < 0.15;
    const closeLon = Math.abs(Number(parsed.longitude) - lon) < 0.15;
    if (!closeLat || !closeLon) return null;
    const ageMs = Date.now() - new Date(parsed.fetchedAt).getTime();
    if (!ignoreMaxAge && (!Number.isFinite(ageMs) || ageMs > WEATHER_CACHE_MAX_AGE_MS)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedWeatherForecast(forecast: DailyWeatherForecast): void {
  try {
    getSafeStorage()?.setItem(WEATHER_CACHE_STORAGE_KEY, JSON.stringify(forecast));
  } catch {
    // ignore quota errors
  }
}

function resolveWeatherApiEndpoint(pathAndQuery: string): string {
  const configuredBase = getConfiguredAppServerUrl();
  if (configuredBase) {
    return `${configuredBase}${pathAndQuery}`;
  }
  return pathAndQuery;
}

async function fetchDirectOpenMeteoForecast(
  lat: number,
  lon: number,
  label?: string
): Promise<DailyWeatherForecast> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    String(lat)
  )}&longitude=${encodeURIComponent(
    String(lon)
  )}&current=temperature_2m,apparent_temperature,weather_code,is_day,precipitation_probability,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&hourly=temperature_2m,weather_code,precipitation_probability&forecast_days=2&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao consultar previsão.');
  const data = await res.json();
  const current = data?.current || {};
  const daily = data?.daily || {};
  const hourly = data?.hourly || {};

  const todayIso =
    Array.isArray(daily.time) && typeof daily.time[0] === 'string'
      ? daily.time[0]
      : new Date().toISOString().slice(0, 10);
  const currentHourPrefix = typeof current.time === 'string' ? current.time.slice(0, 13) : '';
  const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
  const temps: number[] = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
  const codes: number[] = Array.isArray(hourly.weather_code) ? hourly.weather_code : [];
  const precips: number[] = Array.isArray(hourly.precipitation_probability)
    ? hourly.precipitation_probability
    : [];

  const hourlyToday: WeatherHourlyPoint[] = [];
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (typeof t !== 'string' || !t.startsWith(todayIso)) continue;
    if (currentHourPrefix && t.slice(0, 13) < currentHourPrefix) continue;
    hourlyToday.push({
      time: t,
      hourLabel: `${t.slice(11, 13)}h`,
      temp: Math.round(Number(temps[i] ?? current.temperature_2m ?? 0)),
      weatherCode: Number(codes[i] ?? current.weather_code ?? 0),
      precipChance: Math.round(Number(precips[i] ?? 0)),
    });
  }

  return {
    locationLabel: label || 'Sua localização',
    latitude: Number(data?.latitude ?? lat),
    longitude: Number(data?.longitude ?? lon),
    currentTemp: Math.round(Number(current.temperature_2m ?? 0)),
    apparentTemp: Math.round(Number(current.apparent_temperature ?? current.temperature_2m ?? 0)),
    tempMin: Math.round(Number(daily.temperature_2m_min?.[0] ?? current.temperature_2m ?? 0)),
    tempMax: Math.round(Number(daily.temperature_2m_max?.[0] ?? current.temperature_2m ?? 0)),
    weatherCode: Number(current.weather_code ?? daily.weather_code?.[0] ?? 0),
    isDay: Number(current.is_day ?? 1) === 1,
    precipitationChance: Math.round(
      Number(daily.precipitation_probability_max?.[0] ?? current.precipitation_probability ?? 0)
    ),
    windSpeedKmh: Math.round(Number(current.wind_speed_10m ?? 0)),
    hourlyToday: hourlyToday.filter((_, idx) => idx % 3 === 0).slice(0, 5),
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchWeatherForecast(
  lat: number,
  lon: number,
  label?: string
): Promise<DailyWeatherForecast> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
  });
  if (label) params.set('label', label);

  const isStandaloneNative = Capacitor.isNativePlatform() && !getConfiguredAppServerUrl();
  if (isStandaloneNative) {
    const direct = await fetchDirectOpenMeteoForecast(lat, lon, label);
    saveCachedWeatherForecast(direct);
    return direct;
  }

  const endpoint = resolveWeatherApiEndpoint(`/api/weather/forecast?${params.toString()}`);
  const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    let errMsg = 'Não foi possível carregar a previsão do tempo.';
    try {
      const errBody = await response.json();
      if (typeof errBody?.error === 'string' && errBody.error) {
        errMsg = errBody.error;
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }

  const forecast = (await response.json()) as DailyWeatherForecast;
  saveCachedWeatherForecast(forecast);
  return forecast;
}

export async function searchWeatherCities(query: string): Promise<WeatherSearchPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const isStandaloneNative = Capacitor.isNativePlatform() && !getConfiguredAppServerUrl();
  if (isStandaloneNative) {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        trimmed
      )}&count=6&language=pt&format=json`
    );
    if (!res.ok) throw new Error('Não foi possível buscar cidades agora.');
    const data = await res.json();
    const list = Array.isArray(data?.results) ? data.results : [];
    return list.map((item: any) => {
      const name = String(item.name || '').trim();
      const admin1 = typeof item.admin1 === 'string' ? item.admin1.trim() : '';
      return {
        id: Number(item.id) || Math.round(Number(item.latitude) * 1000),
        name,
        admin1: admin1 || undefined,
        country: typeof item.country_code === 'string' ? item.country_code : undefined,
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
        label: admin1 && admin1.toLowerCase() !== name.toLowerCase() ? `${name}, ${admin1}` : name,
      };
    });
  }

  const endpoint = resolveWeatherApiEndpoint(
    `/api/weather/search?q=${encodeURIComponent(trimmed)}`
  );
  const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error('Não foi possível buscar cidades agora.');
  }
  const data = await res.json();
  return Array.isArray(data?.results) ? (data.results as WeatherSearchPlace[]) : [];
}

export function detectBrowserWeatherCoords(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocalização não disponível neste dispositivo.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Permissão de localização negada. Você pode buscar sua cidade manualmente.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Tempo esgotado ao obter localização.'));
        } else {
          reject(new Error('Não foi possível detectar sua localização atual.'));
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 10 * 60 * 1000,
      }
    );
  });
}
