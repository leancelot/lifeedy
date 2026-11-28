import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getDefaultWeatherLocation,
  getWeatherPresentation,
  loadCachedWeatherForecast,
  loadSavedWeatherLocation,
  saveCachedWeatherForecast,
  saveWeatherLocation,
  WEATHER_CACHE_STORAGE_KEY,
  WEATHER_LOCATION_STORAGE_KEY,
} from '../weatherService';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('weatherService', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal('localStorage', memoryStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('maps WMO codes to clear Portuguese descriptions and day/night icons', () => {
    expect(getWeatherPresentation(0, true)).toEqual({
      label: 'Céu limpo',
      icon: 'clear-day',
    });
    expect(getWeatherPresentation(0, false)).toEqual({
      label: 'Noite limpa',
      icon: 'clear-night',
    });
    expect(getWeatherPresentation(2, true)).toEqual({
      label: 'Parcialmente nublado',
      icon: 'partly-cloudy',
    });
    expect(getWeatherPresentation(63, true)).toEqual({
      label: 'Chuva moderada',
      icon: 'rain',
    });
    expect(getWeatherPresentation(95, true)).toEqual({
      label: 'Tempestade',
      icon: 'storm',
    });
  });

  it('persists and loads saved weather location cleanly', () => {
    saveWeatherLocation({
      label: 'Curitiba, Paraná',
      latitude: -25.4284,
      longitude: -49.2733,
      source: 'city',
    });

    const loaded = loadSavedWeatherLocation();
    expect(loaded).toEqual({
      label: 'Curitiba, Paraná',
      latitude: -25.4284,
      longitude: -49.2733,
      source: 'city',
    });
  });

  it('falls back to a valid default location when storage is empty or corrupted', () => {
    memoryStorage.setItem(WEATHER_LOCATION_STORAGE_KEY, '{broken');
    const fallback = loadSavedWeatherLocation();
    const expected = getDefaultWeatherLocation();
    expect(fallback.label).toBe(expected.label);
    expect(typeof fallback.latitude).toBe('number');
    expect(typeof fallback.longitude).toBe('number');
  });

  it('caches and expires weather forecast matching nearby coordinates', () => {
    const sample = {
      locationLabel: 'São Paulo, SP',
      latitude: -23.55,
      longitude: -46.63,
      currentTemp: 25,
      apparentTemp: 26,
      tempMin: 18,
      tempMax: 28,
      weatherCode: 2,
      isDay: true,
      precipitationChance: 20,
      windSpeedKmh: 12,
      hourlyToday: [],
      fetchedAt: new Date().toISOString(),
    };
    saveCachedWeatherForecast(sample);

    expect(loadCachedWeatherForecast(-23.5505, -46.6333)?.currentTemp).toBe(25);
    expect(loadCachedWeatherForecast(-15.79, -47.88)).toBeNull();

    const stale = {
      ...sample,
      fetchedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    };
    memoryStorage.setItem(WEATHER_CACHE_STORAGE_KEY, JSON.stringify(stale));
    expect(loadCachedWeatherForecast(-23.55, -46.63)).toBeNull();
    expect(loadCachedWeatherForecast(-23.55, -46.63, true)?.currentTemp).toBe(25);
  });
});
