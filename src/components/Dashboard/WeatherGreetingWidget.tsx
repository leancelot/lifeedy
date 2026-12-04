import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  CloudSun,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import { hapticSelection, hapticSuccess } from '../../services/hapticsService';
import {
  DailyWeatherForecast,
  detectBrowserWeatherCoords,
  fetchWeatherForecast,
  getWeatherPresentation,
  loadCachedWeatherForecast,
  loadSavedWeatherLocation,
  saveWeatherLocation,
  searchWeatherCities,
  WeatherHourlyPoint,
  WeatherIconKind,
  WeatherLocationPreference,
  WeatherSearchPlace,
} from '../../services/weatherService';

const RECENT_CITIES_STORAGE_KEY = 'lifeedy_weather_recent_cities_v1';

function loadRecentWeatherCities(): WeatherLocationPreference[] {
  try {
    const raw = localStorage.getItem(RECENT_CITIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is WeatherLocationPreference =>
          typeof item?.label === 'string' &&
          typeof item?.latitude === 'number' &&
          typeof item?.longitude === 'number'
      )
      .slice(0, 3);
  } catch {
    return [];
  }
}

function saveRecentWeatherCities(items: WeatherLocationPreference[]): void {
  try {
    localStorage.setItem(RECENT_CITIES_STORAGE_KEY, JSON.stringify(items.slice(0, 3)));
  } catch {
    // ignore storage errors
  }
}

function getWeatherAtmosphere(kind: WeatherIconKind): {
  badgeBg: string;
  heroBg: string;
  accentText: string;
} {
  switch (kind) {
    case 'clear-day':
      return {
        badgeBg: 'bg-[#FAF2E4] dark:bg-[#2A2216]',
        heroBg:
          'bg-linear-to-br from-[#FAF2E4] via-[#F7EFE2] to-[#FFFFFF] dark:from-[#261E14] dark:via-[#1E1A16] dark:to-[#1A1C21]',
        accentText: 'text-[#B46914] dark:text-[#E0A148]',
      };
    case 'clear-night':
      return {
        badgeBg: 'bg-[#EEF1F7] dark:bg-[#1E222E]',
        heroBg:
          'bg-linear-to-br from-[#F2F4F8] via-[#F7F8FA] to-[#FFFFFF] dark:from-[#1A1F2B] dark:via-[#181B22] dark:to-[#1A1C21]',
        accentText: 'text-[#3F5175] dark:text-[#9DB4E5]',
      };
    case 'partly-cloudy':
      return {
        badgeBg: 'bg-[#FAF2E4] dark:bg-[#262018]',
        heroBg:
          'bg-linear-to-br from-[#FAF3E8] via-[#F5F6F8] to-[#FFFFFF] dark:from-[#231F19] dark:via-[#1C1E23] dark:to-[#1A1C21]',
        accentText: 'text-[#B46914] dark:text-[#E0A148]',
      };
    case 'rain':
      return {
        badgeBg: 'bg-[#EAF3FA] dark:bg-[#17232E]',
        heroBg:
          'bg-linear-to-br from-[#ECF4FB] via-[#F5F8FC] to-[#FFFFFF] dark:from-[#16222D] dark:via-[#191E26] dark:to-[#1A1C21]',
        accentText: 'text-sky-700 dark:text-sky-300',
      };
    case 'storm':
      return {
        badgeBg: 'bg-[#FCEEEF] dark:bg-[#2A191C]',
        heroBg:
          'bg-linear-to-br from-[#F9ECEE] via-[#F5F4F7] to-[#FFFFFF] dark:from-[#27181B] dark:via-[#1D1B22] dark:to-[#1A1C21]',
        accentText: 'text-rose-700 dark:text-rose-300',
      };
    case 'snow':
      return {
        badgeBg: 'bg-[#EEF6FC] dark:bg-[#18242E]',
        heroBg:
          'bg-linear-to-br from-[#EFF7FD] via-[#F7FAFC] to-[#FFFFFF] dark:from-[#17232E] dark:via-[#1B2027] dark:to-[#1A1C21]',
        accentText: 'text-sky-600 dark:text-sky-300',
      };
    case 'cloudy':
    case 'fog':
    default:
      return {
        badgeBg: 'bg-[#F2F3F5] dark:bg-[#24272E]',
        heroBg:
          'bg-linear-to-br from-[#F2F3F5] via-[#F7F8FA] to-[#FFFFFF] dark:from-[#22252C] dark:via-[#1D1F25] dark:to-[#1A1C21]',
        accentText: 'text-[#5F6368] dark:text-[#9CA3AF]',
      };
  }
}

function getWeatherTip(forecast: DailyWeatherForecast, activeHour?: WeatherHourlyPoint | null): string {
  const precip = activeHour ? activeHour.precipChance : forecast.precipitationChance;
  const temp = activeHour ? activeHour.temp : forecast.currentTemp;
  const code = activeHour ? activeHour.weatherCode : forecast.weatherCode;
  const { icon } = getWeatherPresentation(code, activeHour ? true : forecast.isDay);

  if (icon === 'storm') return 'Risco de tempestade — priorize deslocamentos seguros.';
  if (precip >= 55 || icon === 'rain') return `Chance alta de chuva (${precip}%) — leve guarda-chuva.`;
  if (forecast.windSpeedKmh >= 30) return `Ventos moderados a fortes (${forecast.windSpeedKmh} km/h).`;
  if (temp >= 31) return 'Calor intenso — mantenha hidratação ao longo do dia.';
  if (temp <= 14) return 'Temperatura baixa — leve um casaco extra.';
  if (icon === 'clear-day') return 'Céu aberto e clima agradável para atividades externas.';
  if (icon === 'clear-night') return 'Noite estável e limpa para descansar ou sair.';
  return 'Tempo estável — bom momento para organizar suas saídas.';
}

const AnimatedWeatherArtwork: React.FC<{
  kind: WeatherIconKind;
  size?: 'sm' | 'lg';
}> = ({ kind, size = 'sm' }) => {
  const dim = size === 'lg' ? 'w-12 h-12' : 'w-8 h-8';

  if (kind === 'clear-day') {
    return (
      <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
        <g className="animate-weather-sun" stroke="#E0A148" strokeWidth="2.4" strokeLinecap="round">
          <line x1="24" y1="5" x2="24" y2="10" />
          <line x1="24" y1="38" x2="24" y2="43" />
          <line x1="5" y1="24" x2="10" y2="24" />
          <line x1="38" y1="24" x2="43" y2="24" />
          <line x1="10.6" y1="10.6" x2="14.2" y2="14.2" />
          <line x1="33.8" y1="33.8" x2="37.4" y2="37.4" />
          <line x1="37.4" y1="10.6" x2="33.8" y2="14.2" />
          <line x1="14.2" y1="33.8" x2="10.6" y2="37.4" />
        </g>
        <circle cx="24" cy="24" r="9.5" fill="#F5B841" />
        <circle cx="21.5" cy="21.5" r="4" fill="#FDE08D" opacity="0.7" />
      </svg>
    );
  }

  if (kind === 'clear-night') {
    return (
      <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
        <g className="animate-weather-float">
          <path
            d="M31.5 29.8A11.5 11.5 0 0 1 18.2 12.5a11.8 11.8 0 1 0 15.8 15.8 11.4 11.4 0 0 1-2.5 1.5Z"
            fill="#8EA8D8"
          />
        </g>
        <circle cx="34" cy="14" r="1.8" fill="#E0A148" className="animate-weather-twinkle" />
        <circle
          cx="38"
          cy="22"
          r="1.3"
          fill="#B7C8EA"
          className="animate-weather-twinkle"
          style={{ animationDelay: '0.9s' }}
        />
      </svg>
    );
  }

  if (kind === 'partly-cloudy') {
    return (
      <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
        <g className="animate-weather-sun" style={{ transformOrigin: '18px 18px' }}>
          <line x1="18" y1="6" x2="18" y2="9.5" stroke="#E0A148" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="7" y1="17" x2="10.5" y2="17" stroke="#E0A148" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="10.2" y1="9.2" x2="12.7" y2="11.7" stroke="#E0A148" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="25.8" y1="9.2" x2="23.3" y2="11.7" stroke="#E0A148" strokeWidth="2.2" strokeLinecap="round" />
        </g>
        <circle cx="18" cy="17.5" r="7" fill="#F5B841" />
        <g className="animate-weather-float">
          <path
            d="M16.5 34.5h17.2a6.3 6.3 0 0 0 .8-12.5 8.5 8.5 0 0 0-16.4-1.6A6.9 6.9 0 0 0 16.5 34.5Z"
            fill="#D8DEE9"
          />
          <path
            d="M16.5 34.5h17.2a6.3 6.3 0 0 0 .8-12.5 8.5 8.5 0 0 0-16.4-1.6A6.9 6.9 0 0 0 16.5 34.5Z"
            fill="currentColor"
            className="text-white/55 dark:text-zinc-300/20"
          />
        </g>
      </svg>
    );
  }

  if (kind === 'cloudy') {
    return (
      <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
        <g className="animate-weather-float" style={{ animationDelay: '0.6s' }}>
          <path
            d="M20 27h14.5a4.8 4.8 0 0 0 .5-9.5 6.8 6.8 0 0 0-13-1.4A5.2 5.2 0 0 0 20 27Z"
            fill="#9CA3AF"
            opacity="0.7"
          />
        </g>
        <g className="animate-weather-float">
          <path
            d="M13.5 35h20a6.5 6.5 0 0 0 .8-12.9 8.8 8.8 0 0 0-17-1.6A7 7 0 0 0 13.5 35Z"
            fill="#CBD5E1"
          />
        </g>
      </svg>
    );
  }

  if (kind === 'fog') {
    return (
      <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
        <g className="animate-weather-float">
          <path
            d="M13.5 26h20a5.8 5.8 0 0 0 .8-11.5 8 8 0 0 0-15.4-1.4A6.2 6.2 0 0 0 13.5 26Z"
            fill="#CBD5E1"
          />
        </g>
        <g stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round">
          <line x1="12" y1="31" x2="35" y2="31" className="animate-weather-mist" />
          <line
            x1="15"
            y1="36.5"
            x2="32"
            y2="36.5"
            className="animate-weather-mist"
            style={{ animationDelay: '0.8s' }}
          />
        </g>
      </svg>
    );
  }

  if (kind === 'rain') {
    return (
      <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
        <g className="animate-weather-float">
          <path
            d="M13.5 28h20a6.2 6.2 0 0 0 .8-12.3 8.5 8.5 0 0 0-16.4-1.5A6.7 6.7 0 0 0 13.5 28Z"
            fill="#94A3B8"
          />
        </g>
        <g stroke="#0EA5E9" strokeWidth="2.4" strokeLinecap="round">
          <line x1="17.5" y1="31" x2="15.5" y2="37" className="animate-weather-rain" />
          <line
            x1="24.5"
            y1="31"
            x2="22.5"
            y2="37"
            className="animate-weather-rain"
            style={{ animationDelay: '0.4s' }}
          />
          <line
            x1="31.5"
            y1="31"
            x2="29.5"
            y2="37"
            className="animate-weather-rain"
            style={{ animationDelay: '0.8s' }}
          />
        </g>
      </svg>
    );
  }

  if (kind === 'storm') {
    return (
      <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
        <g className="animate-weather-float">
          <path
            d="M13 27h21a6 6 0 0 0 .8-11.9 8.4 8.4 0 0 0-16.3-1.5A6.6 6.6 0 0 0 13 27Z"
            fill="#64748B"
          />
        </g>
        <path
          d="M25 27.5l-4.5 7h4l-1.5 6 6.5-8.5h-4l2-4.5Z"
          fill="#F59E0B"
          className="animate-weather-bolt"
        />
        <line
          x1="16.5"
          y1="31"
          x2="14.8"
          y2="36"
          stroke="#38BDF8"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="animate-weather-rain"
        />
      </svg>
    );
  }

  // snow
  return (
    <svg viewBox="0 0 48 48" className={dim} aria-hidden="true">
      <g className="animate-weather-float">
        <path
          d="M13.5 27.5h20a6.2 6.2 0 0 0 .8-12.3 8.5 8.5 0 0 0-16.4-1.5A6.7 6.7 0 0 0 13.5 27.5Z"
          fill="#CBD5E1"
        />
      </g>
      <g fill="#38BDF8">
        <circle cx="17" cy="34" r="2" className="animate-weather-snow" />
        <circle
          cx="24"
          cy="33"
          r="2.2"
          className="animate-weather-snow"
          style={{ animationDelay: '0.6s' }}
        />
        <circle
          cx="31"
          cy="34.5"
          r="2"
          className="animate-weather-snow"
          style={{ animationDelay: '1.2s' }}
        />
      </g>
    </svg>
  );
};

export const WeatherGreetingWidget: React.FC = () => {
  const [locationPref, setLocationPref] = useState<WeatherLocationPreference>(() =>
    loadSavedWeatherLocation()
  );
  const [forecast, setForecast] = useState<DailyWeatherForecast | null>(() => {
    const loc = loadSavedWeatherLocation();
    return loadCachedWeatherForecast(loc.latitude, loc.longitude, true);
  });
  const [recentCities, setRecentCities] = useState<WeatherLocationPreference[]>(() =>
    loadRecentWeatherCities()
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [selectedHourTime, setSelectedHourTime] = useState<string | null>(null);

  // City search / GPS state inside popover
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<WeatherSearchPlace[]>([]);
  const [isSearchingCity, setIsSearchingCity] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [pickerFeedback, setPickerFeedback] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  const rememberCity = useCallback((loc: WeatherLocationPreference) => {
    setRecentCities((prev) => {
      const next = [
        loc,
        ...prev.filter(
          (item) =>
            item.label.toLowerCase() !== loc.label.toLowerCase() &&
            (Math.abs(item.latitude - loc.latitude) > 0.05 ||
              Math.abs(item.longitude - loc.longitude) > 0.05)
        ),
      ].slice(0, 3);
      saveRecentWeatherCities(next);
      return next;
    });
  }, []);

  const loadWeather = useCallback(
    async (loc: WeatherLocationPreference, forceRefresh = false) => {
      if (!forceRefresh) {
        const freshCached = loadCachedWeatherForecast(loc.latitude, loc.longitude, false);
        if (freshCached) {
          setForecast(freshCached);
          setErrorMsg(null);
          return;
        }
      }

      setIsLoading(true);
      setErrorMsg(null);
      try {
        const labelArg = loc.source === 'gps' ? undefined : loc.label;
        const next = await fetchWeatherForecast(loc.latitude, loc.longitude, labelArg);
        setForecast(next);
        setSelectedHourTime(null);
        if (loc.source === 'gps' && next.locationLabel && next.locationLabel !== loc.label) {
          const updatedLoc: WeatherLocationPreference = {
            ...loc,
            label: next.locationLabel,
          };
          setLocationPref(updatedLoc);
          saveWeatherLocation(updatedLoc);
          rememberCity(updatedLoc);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Não foi possível atualizar o clima.');
      } finally {
        setIsLoading(false);
      }
    },
    [rememberCity]
  );

  useEffect(() => {
    void loadWeather(locationPref, false);
  }, [locationPref, loadWeather]);

  useEffect(() => {
    if (!isExpanded) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExpanded]);

  useEffect(() => {
    if (!isExpanded) return;
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setCityResults([]);
      setIsSearchingCity(false);
      return;
    }

    let cancelled = false;
    setIsSearchingCity(true);
    const timer = setTimeout(() => {
      searchWeatherCities(trimmed)
        .then((list) => {
          if (!cancelled) {
            setCityResults(list);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCityResults([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsSearchingCity(false);
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cityQuery, isExpanded]);

  const handleSelectCity = (place: WeatherSearchPlace) => {
    hapticSuccess();
    const nextLoc: WeatherLocationPreference = {
      label: place.label,
      latitude: place.latitude,
      longitude: place.longitude,
      source: 'city',
    };
    setLocationPref(nextLoc);
    saveWeatherLocation(nextLoc);
    rememberCity(nextLoc);
    setCityQuery('');
    setCityResults([]);
    setPickerFeedback(null);
    void loadWeather(nextLoc, true);
  };

  const handleSelectRecentCity = (city: WeatherLocationPreference) => {
    hapticSelection();
    setLocationPref(city);
    saveWeatherLocation(city);
    rememberCity(city);
    setPickerFeedback(null);
    void loadWeather(city, false);
  };

  const handleUseGps = async () => {
    hapticSelection();
    setIsDetectingGps(true);
    setPickerFeedback(null);
    try {
      const coords = await detectBrowserWeatherCoords();
      const nextLoc: WeatherLocationPreference = {
        label: 'Sua localização',
        latitude: coords.latitude,
        longitude: coords.longitude,
        source: 'gps',
      };
      setLocationPref(nextLoc);
      saveWeatherLocation(nextLoc);
      hapticSuccess();
      await loadWeather(nextLoc, true);
    } catch (err: any) {
      setPickerFeedback(err?.message || 'Não foi possível obter sua localização.');
    } finally {
      setIsDetectingGps(false);
    }
  };

  const selectedHourSlot = useMemo(() => {
    if (!forecast || !selectedHourTime) return null;
    return forecast.hourlyToday.find((slot) => slot.time === selectedHourTime) || null;
  }, [forecast, selectedHourTime]);

  const presentation = forecast
    ? getWeatherPresentation(
        selectedHourSlot ? selectedHourSlot.weatherCode : forecast.weatherCode,
        selectedHourSlot ? true : forecast.isDay
      )
    : null;

  const atmosphere = presentation
    ? getWeatherAtmosphere(presentation.icon)
    : getWeatherAtmosphere('partly-cloudy');

  const hourlyTempBounds = useMemo(() => {
    if (!forecast || forecast.hourlyToday.length === 0) {
      return { min: 0, max: 1 };
    }
    const temps = forecast.hourlyToday.map((s) => s.temp);
    const min = Math.min(...temps);
    const max = Math.max(...temps);
    return { min, max: max === min ? min + 1 : max };
  }, [forecast]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => {
          hapticSelection();
          setIsExpanded((prev) => !prev);
        }}
        aria-expanded={isExpanded}
        aria-label="Previsão do tempo para hoje — toque para detalhes ou alterar cidade"
        className={`pressable w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors shadow-[0_1px_2px_rgba(17,18,21,0.03)] ${
          isExpanded
            ? 'bg-white dark:bg-[#1A1C21] border-[#1A1B1E] dark:border-[#F4F5F7]'
            : 'bg-white dark:bg-[#1A1C21] border-[#E5E7EB] dark:border-[#2A2D35] hover:border-[#D1D5DB] dark:hover:border-[#3A3F4B]'
        }`}
      >
        {forecast && presentation ? (
          <>
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div
                className={`w-10 h-10 rounded-xl ${atmosphere.badgeBg} flex items-center justify-center shrink-0 transition-colors`}
              >
                <AnimatedWeatherArtwork kind={presentation.icon} size="sm" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="text-lg font-bold font-editorial-num text-[#1A1B1E] dark:text-[#F4F5F7] leading-none shrink-0">
                    {forecast.currentTemp}°
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                    {presentation.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#5F6368] dark:text-[#9CA3AF] mt-0.5">
                  <span className="font-mono tabular-nums">
                    {forecast.tempMin}° / {forecast.tempMax}°
                  </span>
                  {forecast.precipitationChance >= 10 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-300 font-semibold font-mono tabular-nums">
                        <Droplets className="w-3 h-3 shrink-0" />
                        {forecast.precipitationChance}%
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 min-w-0">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-[140px] sm:max-w-[220px]">
                      {forecast.locationLabel || locationPref.label}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="hidden sm:inline text-[11px] font-medium text-[#5F6368] dark:text-[#9CA3AF]">
                {isExpanded ? 'Fechar' : 'Detalhes'}
              </span>
              <span className="w-7 h-7 rounded-full bg-[#F2F3F5] dark:bg-[#24272E] flex items-center justify-center text-[#5F6368] dark:text-[#9CA3AF]">
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-150 ${
                    isExpanded ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between w-full gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#FAF2E4] dark:bg-[#231D16] flex items-center justify-center shrink-0">
                <CloudSun
                  className={`w-5 h-5 text-[#B46914] dark:text-[#E0A148] ${
                    isLoading ? 'animate-pulse' : ''
                  }`}
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] truncate">
                  {isLoading
                    ? 'Carregando previsão do dia...'
                    : errorMsg
                      ? 'Previsão indisponível'
                      : 'Previsão do dia'}
                </p>
                <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] truncate">
                  {locationPref.label}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-[#5F6368] dark:text-[#9CA3AF] shrink-0 transition-transform duration-150 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </div>
        )}
      </button>

      {isExpanded && (
        <div className="mt-2 w-full bg-white dark:bg-[#1A1C21] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-3xl shadow-xl overflow-hidden animate-sheet-up">
          {/* Painel Atmosférico Principal */}
          {forecast && presentation && (
            <div className={`${atmosphere.heroBg} p-4 sm:p-5 border-b border-[#E5E7EB]/80 dark:border-[#2A2D35] space-y-3`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-white/85 dark:bg-[#1A1C21]/85 border border-black/5 dark:border-white/10 flex items-center justify-center shrink-0 shadow-xs">
                    <AnimatedWeatherArtwork kind={presentation.icon} size="lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl sm:text-3xl font-bold font-editorial-num text-[#1A1B1E] dark:text-[#F4F5F7] leading-none">
                        {selectedHourSlot ? selectedHourSlot.temp : forecast.currentTemp}°
                      </span>
                      {selectedHourSlot && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticSelection();
                            setSelectedHourTime(null);
                          }}
                          className="px-2 py-0.5 rounded-full bg-[#1A1B1E] dark:bg-[#F4F5F7] text-white dark:text-[#111215] text-[11px] font-semibold cursor-pointer"
                        >
                          {selectedHourSlot.hourLabel} · Voltar
                        </button>
                      )}
                    </div>
                    <p className={`text-xs sm:text-sm font-semibold mt-1 truncate ${atmosphere.accentText}`}>
                      {presentation.label}
                    </p>
                    <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] flex items-center gap-1 truncate mt-0.5">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{forecast.locationLabel || locationPref.label}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      void loadWeather(locationPref, true);
                    }}
                    disabled={isLoading}
                    aria-label="Atualizar previsão"
                    title="Atualizar previsão"
                    className="pressable w-9 h-9 rounded-full bg-white/80 dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35] text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsExpanded(false)}
                    aria-label="Fechar detalhes do clima"
                    className="pressable w-9 h-9 rounded-full bg-white/80 dark:bg-[#24272E] border border-[#E5E7EB] dark:border-[#2A2D35] text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Métricas limpas do momento */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-2xl bg-white/75 dark:bg-[#1A1C21]/75 border border-black/5 dark:border-white/5 px-3 py-2">
                  <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] flex items-center gap-1">
                    <Thermometer className="w-3 h-3 shrink-0" />
                    <span>Sensação</span>
                  </p>
                  <p className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7] mt-0.5">
                    {forecast.apparentTemp}°
                  </p>
                </div>
                <div className="rounded-2xl bg-white/75 dark:bg-[#1A1C21]/75 border border-black/5 dark:border-white/5 px-3 py-2">
                  <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] flex items-center gap-1">
                    <Wind className="w-3 h-3 shrink-0" />
                    <span>Vento</span>
                  </p>
                  <p className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7] mt-0.5">
                    {forecast.windSpeedKmh} km/h
                  </p>
                </div>
                <div className="rounded-2xl bg-white/75 dark:bg-[#1A1C21]/75 border border-black/5 dark:border-white/5 px-3 py-2">
                  <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] flex items-center gap-1">
                    <Droplets className="w-3 h-3 shrink-0" />
                    <span>Chuva</span>
                  </p>
                  <p className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#1A1B1E] dark:text-[#F4F5F7] mt-0.5">
                    {selectedHourSlot ? selectedHourSlot.precipChance : forecast.precipitationChance}%
                  </p>
                </div>
              </div>

              <p className="text-[11px] font-medium text-[#5F6368] dark:text-[#9CA3AF] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#B46914] dark:text-[#E0A148] shrink-0" />
                <span>{getWeatherTip(forecast, selectedHourSlot)}</span>
              </p>
            </div>
          )}

          <div className="p-4 space-y-3.5">
            {errorMsg && (
              <p className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}

            {/* Faixa Horária Interativa (toque em um horário para inspecionar) */}
            {forecast && forecast.hourlyToday.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#5F6368] dark:text-[#9CA3AF]">
                    Previsão por horário · toque para simular
                  </p>
                  {selectedHourSlot && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setSelectedHourTime(null);
                      }}
                      className="text-[11px] font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] hover:underline cursor-pointer"
                    >
                      Ver agora
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {forecast.hourlyToday.map((slot) => {
                    const slotPres = getWeatherPresentation(slot.weatherCode, true);
                    const isSelected = selectedHourTime === slot.time;
                    const ratio =
                      (slot.temp - hourlyTempBounds.min) /
                      (hourlyTempBounds.max - hourlyTempBounds.min);
                    const barHeightPct = Math.round(28 + ratio * 60);

                    return (
                      <button
                        key={slot.time}
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setSelectedHourTime((prev) => (prev === slot.time ? null : slot.time));
                        }}
                        aria-pressed={isSelected}
                        className={`pressable rounded-2xl py-2.5 px-1.5 flex flex-col items-center gap-1.5 text-center border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#1A1B1E] dark:bg-[#F4F5F7] border-[#1A1B1E] dark:border-[#F4F5F7] text-white dark:text-[#111215]'
                            : 'bg-[#F7F8FA] dark:bg-[#24272E]/70 border-transparent hover:border-[#E5E7EB] dark:hover:border-[#3A3F4B] text-[#1A1B1E] dark:text-[#F4F5F7]'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
                            isSelected
                              ? 'text-white/80 dark:text-[#111215]/75'
                              : 'text-[#5F6368] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {slot.hourLabel}
                        </span>

                        <AnimatedWeatherArtwork kind={slotPres.icon} size="sm" />

                        <span className="text-xs font-bold font-mono tabular-nums">
                          {slot.temp}°
                        </span>

                        {/* Barra proporcional de temperatura */}
                        <div className="w-6 h-5 flex items-end justify-center">
                          <span
                            className={`w-1.5 rounded-full transition-transform duration-200 ${
                              isSelected
                                ? 'bg-[#E0A148] dark:bg-[#B46914]'
                                : 'bg-[#D1D5DB] dark:bg-[#4B5563]'
                            }`}
                            style={{ height: `${barHeightPct}%` }}
                          />
                        </div>

                        {slot.precipChance >= 15 ? (
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              isSelected
                                ? 'text-sky-200 dark:text-sky-700'
                                : 'text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {slot.precipChance}%
                          </span>
                        ) : (
                          <span className="text-[11px] opacity-0 select-none" aria-hidden="true">
                            0%
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Seleção de cidade, recentes ou GPS */}
            <div className="pt-3 border-t border-[#F2F3F5] dark:border-[#24272E] space-y-2.5">
              {recentCities.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] mr-0.5">
                    Recentes:
                  </span>
                  {recentCities.map((city) => {
                    const isCurrent =
                      city.label.toLowerCase() === locationPref.label.toLowerCase();
                    return (
                      <button
                        key={`${city.label}-${city.latitude}`}
                        type="button"
                        onClick={() => handleSelectRecentCity(city)}
                        className={`pressable h-7 px-2.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                          isCurrent
                            ? 'bg-[#FAF2E4] dark:bg-[#2A2216] text-[#8A5A19] dark:text-[#E0A148] border border-[#EADBC3] dark:border-[#4A3B26]'
                            : 'bg-[#F2F3F5] dark:bg-[#24272E] text-[#5F6368] dark:text-[#9CA3AF] hover:text-[#1A1B1E] dark:hover:text-[#F4F5F7]'
                        }`}
                      >
                        {city.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#80868B] pointer-events-none" />
                  <input
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Trocar cidade..."
                    aria-label="Buscar cidade para previsão do tempo"
                    className="lifeedy-field min-h-0 h-10 pl-9 pr-3 text-xs rounded-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleUseGps()}
                  disabled={isDetectingGps}
                  title="Usar localização atual"
                  className="pressable h-10 px-3.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2D35] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] text-xs font-semibold text-[#1A1B1E] dark:text-[#F4F5F7] inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap"
                >
                  <LocateFixed className={`w-3.5 h-3.5 ${isDetectingGps ? 'animate-pulse' : ''}`} />
                  <span>{isDetectingGps ? 'Local...' : 'GPS'}</span>
                </button>
              </div>

              {pickerFeedback && (
                <p className="text-[11px] text-[#8A5A19] dark:text-[#E0A148] leading-snug">
                  {pickerFeedback}
                </p>
              )}

              {isSearchingCity && (
                <p className="text-[11px] text-[#5F6368] dark:text-[#9CA3AF] px-1">
                  Buscando cidades...
                </p>
              )}

              {!isSearchingCity && cityResults.length > 0 && (
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {cityResults.map((place) => (
                    <button
                      key={`${place.id}-${place.latitude}`}
                      type="button"
                      onClick={() => handleSelectCity(place)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl text-left text-xs text-[#1A1B1E] dark:text-[#F4F5F7] hover:bg-[#F2F3F5] dark:hover:bg-[#24272E] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate font-medium">{place.label}</span>
                      {place.country && (
                        <span className="text-[11px] font-mono text-[#5F6368] dark:text-[#9CA3AF] shrink-0">
                          {place.country}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
