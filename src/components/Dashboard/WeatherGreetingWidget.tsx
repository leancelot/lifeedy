import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  LocateFixed,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Snowflake,
  Sun,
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
  WeatherIconKind,
  WeatherLocationPreference,
  WeatherSearchPlace,
} from '../../services/weatherService';

function WeatherGlyph({
  kind,
  className = 'w-4 h-4',
}: {
  kind: WeatherIconKind;
  className?: string;
}) {
  switch (kind) {
    case 'clear-day':
      return <Sun className={`${className} text-amber-500`} />;
    case 'clear-night':
      return <Moon className={`${className} text-indigo-400 dark:text-indigo-300`} />;
    case 'partly-cloudy':
      return <CloudSun className={`${className} text-amber-500 dark:text-amber-400`} />;
    case 'cloudy':
      return <Cloud className={`${className} text-zinc-500 dark:text-zinc-400`} />;
    case 'fog':
      return <CloudFog className={`${className} text-zinc-500 dark:text-zinc-400`} />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-600 dark:text-sky-400`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-rose-500 dark:text-rose-400`} />;
    case 'snow':
      return <Snowflake className={`${className} text-sky-500 dark:text-sky-300`} />;
  }
}

export const WeatherGreetingWidget: React.FC = () => {
  const [locationPref, setLocationPref] = useState<WeatherLocationPreference>(() =>
    loadSavedWeatherLocation()
  );
  const [forecast, setForecast] = useState<DailyWeatherForecast | null>(() => {
    const loc = loadSavedWeatherLocation();
    return loadCachedWeatherForecast(loc.latitude, loc.longitude, true);
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // City search / GPS state inside popover
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<WeatherSearchPlace[]>([]);
  const [isSearchingCity, setIsSearchingCity] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [pickerFeedback, setPickerFeedback] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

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
        if (loc.source === 'gps' && next.locationLabel && next.locationLabel !== loc.label) {
          const updatedLoc: WeatherLocationPreference = {
            ...loc,
            label: next.locationLabel,
          };
          setLocationPref(updatedLoc);
          saveWeatherLocation(updatedLoc);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Não foi possível atualizar o clima.');
      } finally {
        setIsLoading(false);
      }
    },
    []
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
    setCityQuery('');
    setCityResults([]);
    setPickerFeedback(null);
    void loadWeather(nextLoc, true);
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

  const presentation = forecast
    ? getWeatherPresentation(forecast.weatherCode, forecast.isDay)
    : null;

  return (
    <div ref={containerRef} className="relative w-full sm:w-auto sm:max-w-sm">
      <button
        type="button"
        onClick={() => {
          hapticSelection();
          setIsExpanded((prev) => !prev);
        }}
        aria-expanded={isExpanded}
        aria-label="Previsão do tempo para hoje — toque para detalhes ou alterar cidade"
        className="pressable w-full sm:w-auto min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-[0_1px_2px_rgba(28,23,21,0.04)] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
      >
        {forecast && presentation ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-50/90 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                <WeatherGlyph kind={presentation.icon} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 leading-none">
                    {forecast.currentTemp}°
                  </span>
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 truncate">
                    {presentation.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                  <span className="font-mono tabular-nums">
                    {forecast.tempMin}° / {forecast.tempMax}°
                  </span>
                  {forecast.precipitationChance >= 10 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400 font-medium font-mono tabular-nums">
                        <Droplets className="w-3 h-3" />
                        {forecast.precipitationChance}%
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-[120px]">
                      {forecast.locationLabel || locationPref.label}
                    </span>
                  </span>
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-150 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </>
        ) : (
          <div className="flex items-center justify-between w-full gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                <CloudSun className={`w-4 h-4 text-amber-500 ${isLoading ? 'animate-pulse' : ''}`} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                  {isLoading
                    ? 'Carregando previsão do dia...'
                    : errorMsg
                      ? 'Previsão indisponível'
                      : 'Previsão do dia'}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {locationPref.label}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-150 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </div>
        )}
      </button>

      {isExpanded && (
        <div className="mt-2 sm:absolute sm:right-0 sm:w-[330px] z-30 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-4 space-y-3.5 animate-sheet-up">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="truncate">{forecast?.locationLabel || locationPref.label}</span>
              </p>
              {forecast && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-2 font-mono tabular-nums">
                  <span>Sensação {forecast.apparentTemp}°</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Wind className="w-3 h-3" />
                    {forecast.windSpeedKmh} km/h
                  </span>
                  <span>·</span>
                  <span>Chuva {forecast.precipitationChance}%</span>
                </p>
              )}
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
                className="pressable w-8 h-8 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                aria-label="Fechar detalhes do clima"
                className="pressable w-8 h-8 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 rounded-xl px-2.5 py-2">
              {errorMsg}
            </p>
          )}

          {/* Faixa horária de hoje */}
          {forecast && forecast.hourlyToday.length > 0 && (
            <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              {forecast.hourlyToday.map((slot) => {
                const slotPres = getWeatherPresentation(slot.weatherCode, true);
                return (
                  <div
                    key={slot.time}
                    className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 py-2 px-1 flex flex-col items-center gap-1 text-center"
                  >
                    <span className="text-[10px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {slot.hourLabel}
                    </span>
                    <WeatherGlyph kind={slotPres.icon} className="w-4 h-4" />
                    <span className="text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                      {slot.temp}°
                    </span>
                    {slot.precipChance >= 15 && (
                      <span className="text-[9px] font-mono tabular-nums text-sky-600 dark:text-sky-400">
                        {slot.precipChance}%
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Seleção de cidade ou GPS */}
          <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Trocar cidade..."
                  aria-label="Buscar cidade para previsão do tempo"
                  className="lifeedy-field min-h-0 h-9 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleUseGps()}
                disabled={isDetectingGps}
                title="Usar localização atual"
                className="pressable h-9 px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap"
              >
                <LocateFixed className={`w-3.5 h-3.5 ${isDetectingGps ? 'animate-pulse' : ''}`} />
                <span>{isDetectingGps ? 'Local...' : 'GPS'}</span>
              </button>
            </div>

            {pickerFeedback && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                {pickerFeedback}
              </p>
            )}

            {isSearchingCity && (
              <p className="text-[11px] text-zinc-400 px-1">Buscando cidades...</p>
            )}

            {!isSearchingCity && cityResults.length > 0 && (
              <div className="max-h-36 overflow-y-auto space-y-1">
                {cityResults.map((place) => (
                  <button
                    key={`${place.id}-${place.latitude}`}
                    type="button"
                    onClick={() => handleSelectCity(place)}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-left text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate font-medium">{place.label}</span>
                    {place.country && (
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {place.country}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
