import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearGoogleCalendarCache,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  GoogleCalendarAuthError,
  listGoogleCalendarEvents,
  listGoogleCalendars,
  loadGoogleCalendarCache,
  saveGoogleCalendarCache,
  updateGoogleCalendarEvent,
} from '../../services/googleCalendarService';
import {
  clearCachedDriveAccessToken,
  getCachedDriveAccessToken,
  GoogleAccountProfile,
} from '../../services/googleDriveBackupService';
import { recordAppError } from '../../services/errorJournalService';
import { hapticSuccess, hapticWarning } from '../../services/hapticsService';
import {
  GoogleCalendarCacheSnapshot,
  GoogleCalendarMeta,
  LocalCalendarEvent,
} from '../../types';
import { ConfirmActionInput } from './useConfirmDialog';
import { CalendarEventPayload } from './useLocalCalendarActions';

interface UseGoogleCalendarOptions {
  googleUser: GoogleAccountProfile | null;
  hasActiveGoogleSession: boolean;
  isOnline: boolean;
  confirmDestructiveAction: (config: ConfirmActionInput) => void;
  showUndoToast: (message: string, onUndo: () => void) => void;
}

export interface GoogleCalendarHookState {
  calendars: GoogleCalendarMeta[];
  selectedCalendarIds: string[];
  defaultTargetCalendarId: string;
  cachedEventsCount: number;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  syncError: string | null;
  hasLiveSession: boolean;
  isConnectedAccount: boolean;
}

function getDefaultSyncWindow(): { timeMinIso: string; timeMaxIso: string } {
  const now = new Date();
  const min = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0);
  const max = new Date(now.getFullYear(), now.getMonth() + 4, 0, 23, 59, 59);
  return {
    timeMinIso: min.toISOString(),
    timeMaxIso: max.toISOString(),
  };
}

export function useGoogleCalendar({
  googleUser,
  hasActiveGoogleSession,
  isOnline,
  confirmDestructiveAction,
  showUndoToast,
}: UseGoogleCalendarOptions) {
  const [cache, setCache] = useState<GoogleCalendarCacheSnapshot>(() =>
    loadGoogleCalendarCache()
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [tokenExpiredNeedsReconnect, setTokenExpiredNeedsReconnect] = useState(false);

  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const autoSyncedUidRef = useRef<string | null>(null);

  const persistCache = useCallback((next: GoogleCalendarCacheSnapshot) => {
    setCache(next);
    saveGoogleCalendarCache(next);
  }, []);

  const syncGoogleCalendarNow = useCallback(
    async (options?: {
      tokenOverride?: string | null;
      calendarIdsOverride?: string[];
      timeMin?: Date;
      timeMax?: Date;
    }): Promise<{ ok: boolean; count?: number; error?: string }> => {
      const token = options?.tokenOverride ?? getCachedDriveAccessToken();
      if (!token) {
        const msg =
          'Sua sessão do Google expirou ou está offline. Toque em "Sincronizar ao vivo" / reconectar para atualizar.';
        setTokenExpiredNeedsReconnect(true);
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      if (!isOnline) {
        const msg = 'Sem internet no momento. Exibindo últimos eventos salvos em cache.';
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      setIsSyncing(true);
      setSyncError(null);

      try {
        const calendars = await listGoogleCalendars(token);
        const currentSelected =
          options?.calendarIdsOverride ?? cacheRef.current.selectedCalendarIds;
        const validCalendarIds = new Set(calendars.map((c) => c.id));
        let nextSelected = currentSelected.filter((id) => validCalendarIds.has(id));
        if (nextSelected.length === 0) {
          const primaryCal = calendars.find((c) => c.primary) || calendars[0];
          nextSelected = primaryCal ? [primaryCal.id] : [];
        }

        let nextDefaultTarget = cacheRef.current.defaultTargetCalendarId;
        const writableCalendars = calendars.filter(
          (c) => c.accessRole === 'owner' || c.accessRole === 'writer'
        );
        if (
          !writableCalendars.some((c) => c.id === nextDefaultTarget)
        ) {
          const primaryWritable =
            writableCalendars.find((c) => c.primary) || writableCalendars[0] || calendars[0];
          nextDefaultTarget = primaryWritable?.id || 'primary';
        }

        const defaultWindow = getDefaultSyncWindow();
        const timeMinIso = options?.timeMin
          ? options.timeMin.toISOString()
          : defaultWindow.timeMinIso;
        const timeMaxIso = options?.timeMax
          ? options.timeMax.toISOString()
          : defaultWindow.timeMaxIso;

        const fetchedPerCalendar = await Promise.all(
          nextSelected.map(async (calId) => {
            const meta = calendars.find((c) => c.id === calId);
            return listGoogleCalendarEvents(
              token,
              calId,
              timeMinIso,
              timeMaxIso,
              meta?.summary || 'Google Agenda',
              meta?.accessRole
            );
          })
        );

        const mergedEvents = fetchedPerCalendar.flat();
        const nextSnapshot: GoogleCalendarCacheSnapshot = {
          calendars,
          selectedCalendarIds: nextSelected,
          defaultTargetCalendarId: nextDefaultTarget,
          events: mergedEvents,
          lastSyncedAt: new Date().toISOString(),
        };

        setTokenExpiredNeedsReconnect(false);
        persistCache(nextSnapshot);
        return { ok: true, count: mergedEvents.length };
      } catch (err: unknown) {
        if (err instanceof GoogleCalendarAuthError) {
          clearCachedDriveAccessToken();
          setTokenExpiredNeedsReconnect(true);
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Não foi possível sincronizar o Google Agenda.';
        setSyncError(msg);
        recordAppError('googleCalendar.sync', err);
        return { ok: false, error: msg };
      } finally {
        setIsSyncing(false);
      }
    },
    [isOnline, persistCache]
  );

  // Sincroniza automaticamente ao autenticar com token ativo na sessão
  useEffect(() => {
    if (!googleUser) {
      autoSyncedUidRef.current = null;
      setTokenExpiredNeedsReconnect(false);
      return;
    }
    if (!hasActiveGoogleSession || !isOnline) return;
    if (autoSyncedUidRef.current === `${googleUser.uid}:active`) return;
    autoSyncedUidRef.current = `${googleUser.uid}:active`;
    setTokenExpiredNeedsReconnect(false);
    void syncGoogleCalendarNow();
  }, [googleUser, hasActiveGoogleSession, isOnline, syncGoogleCalendarNow]);

  const toggleSelectedCalendar = useCallback(
    (calendarId: string) => {
      const current = cacheRef.current;
      const exists = current.selectedCalendarIds.includes(calendarId);
      const nextSelected = exists
        ? current.selectedCalendarIds.filter((id) => id !== calendarId)
        : [...current.selectedCalendarIds, calendarId];

      if (nextSelected.length === 0) return;

      const updated: GoogleCalendarCacheSnapshot = {
        ...current,
        selectedCalendarIds: nextSelected,
      };
      persistCache(updated);

      if (getCachedDriveAccessToken() && isOnline) {
        void syncGoogleCalendarNow({ calendarIdsOverride: nextSelected });
      }
    },
    [isOnline, persistCache, syncGoogleCalendarNow]
  );

  const setDefaultTargetCalendar = useCallback(
    (calendarId: string) => {
      const updated: GoogleCalendarCacheSnapshot = {
        ...cacheRef.current,
        defaultTargetCalendarId: calendarId,
      };
      persistCache(updated);
    },
    [persistCache]
  );

  const createGoogleEvent = useCallback(
    async (
      payload: CalendarEventPayload,
      calendarIdOverride?: string
    ): Promise<{ ok: boolean; event?: LocalCalendarEvent; error?: string }> => {
      const token = getCachedDriveAccessToken();
      if (!token) {
        setTokenExpiredNeedsReconnect(true);
        const msg = 'Reconecte sua conta Google para salvar eventos no Google Agenda.';
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      const targetCalendarId =
        calendarIdOverride || cacheRef.current.defaultTargetCalendarId || 'primary';
      const meta = cacheRef.current.calendars.find((c) => c.id === targetCalendarId);
      const calendarSummary = meta?.summary || 'Google Agenda';

      setIsSyncing(true);
      setSyncError(null);
      try {
        const created = await createGoogleCalendarEvent(
          token,
          targetCalendarId,
          payload,
          calendarSummary
        );
        const current = cacheRef.current;
        const selected = current.selectedCalendarIds.includes(targetCalendarId)
          ? current.selectedCalendarIds
          : [...current.selectedCalendarIds, targetCalendarId];
        persistCache({
          ...current,
          selectedCalendarIds: selected,
          events: [created, ...current.events.filter((e) => e.id !== created.id)],
          lastSyncedAt: new Date().toISOString(),
        });
        hapticSuccess();
        showUndoToast(`"${created.summary}" salvo no Google Agenda.`, () => {});
        return { ok: true, event: created };
      } catch (err: unknown) {
        if (err instanceof GoogleCalendarAuthError) {
          clearCachedDriveAccessToken();
          setTokenExpiredNeedsReconnect(true);
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Erro ao criar compromisso no Google Agenda.';
        setSyncError(msg);
        recordAppError('googleCalendar.create', err);
        return { ok: false, error: msg };
      } finally {
        setIsSyncing(false);
      }
    },
    [persistCache, showUndoToast]
  );

  const updateGoogleEvent = useCallback(
    (
      targetEvent: LocalCalendarEvent,
      payload: CalendarEventPayload,
      onCompleted?: (updated: LocalCalendarEvent) => void
    ) => {
      const calId = targetEvent.googleCalendarId || targetEvent.calendarId || 'primary';
      const eventId =
        targetEvent.googleEventId ||
        targetEvent.id.replace(/^gcal:[^:]+:/, '');
      const calSummary = targetEvent.calendarSummary || 'Google Agenda';

      confirmDestructiveAction({
        title: 'Atualizar evento no Google Agenda?',
        message: `Confirmar alteração de "${payload.summary || targetEvent.summary}" na agenda "${calSummary}"? A mudança será aplicada na sua conta Google.`,
        confirmText: 'Salvar no Google',
        isDestructive: false,
        onConfirm: () => {
          void (async () => {
            const token = getCachedDriveAccessToken();
            if (!token) {
              setTokenExpiredNeedsReconnect(true);
              setSyncError(
                'Reconecte sua conta Google para atualizar eventos no Google Agenda.'
              );
              return;
            }
            setIsSyncing(true);
            setSyncError(null);
            try {
              const updated = await updateGoogleCalendarEvent(
                token,
                calId,
                eventId,
                payload,
                calSummary
              );
              const current = cacheRef.current;
              persistCache({
                ...current,
                events: current.events.map((ev) =>
                  ev.id === targetEvent.id || ev.googleEventId === eventId ? updated : ev
                ),
                lastSyncedAt: new Date().toISOString(),
              });
              hapticSuccess();
              onCompleted?.(updated);
            } catch (err: unknown) {
              if (err instanceof GoogleCalendarAuthError) {
                clearCachedDriveAccessToken();
                setTokenExpiredNeedsReconnect(true);
              }
              const msg =
                err instanceof Error
                  ? err.message
                  : 'Erro ao atualizar evento no Google Agenda.';
              setSyncError(msg);
              recordAppError('googleCalendar.update', err);
            } finally {
              setIsSyncing(false);
            }
          })();
        },
      });
    },
    [confirmDestructiveAction, persistCache]
  );

  const removeGoogleEvent = useCallback(
    (targetEvent: LocalCalendarEvent, onCompleted?: () => void) => {
      const calId = targetEvent.googleCalendarId || targetEvent.calendarId || 'primary';
      const eventId =
        targetEvent.googleEventId ||
        targetEvent.id.replace(/^gcal:[^:]+:/, '');
      const calSummary = targetEvent.calendarSummary || 'Google Agenda';

      confirmDestructiveAction({
        title: 'Excluir evento do Google Agenda?',
        message: `Tem certeza que deseja excluir "${targetEvent.summary}" da agenda "${calSummary}"? Esta ação remove o compromisso da sua conta Google.`,
        confirmText: 'Excluir do Google',
        isDestructive: true,
        onConfirm: () => {
          void (async () => {
            const token = getCachedDriveAccessToken();
            if (!token) {
              setTokenExpiredNeedsReconnect(true);
              setSyncError(
                'Reconecte sua conta Google para excluir eventos no Google Agenda.'
              );
              return;
            }
            setIsSyncing(true);
            setSyncError(null);
            try {
              await deleteGoogleCalendarEvent(token, calId, eventId);
              const current = cacheRef.current;
              persistCache({
                ...current,
                events: current.events.filter(
                  (ev) => ev.id !== targetEvent.id && ev.googleEventId !== eventId
                ),
                lastSyncedAt: new Date().toISOString(),
              });
              hapticWarning();
              onCompleted?.();
            } catch (err: unknown) {
              if (err instanceof GoogleCalendarAuthError) {
                clearCachedDriveAccessToken();
                setTokenExpiredNeedsReconnect(true);
              }
              const msg =
                err instanceof Error
                  ? err.message
                  : 'Erro ao excluir evento no Google Agenda.';
              setSyncError(msg);
              recordAppError('googleCalendar.delete', err);
            } finally {
              setIsSyncing(false);
            }
          })();
        },
      });
    },
    [confirmDestructiveAction, persistCache]
  );

  const resetGoogleCalendarCache = useCallback(() => {
    clearGoogleCalendarCache();
    autoSyncedUidRef.current = null;
    setTokenExpiredNeedsReconnect(false);
    setSyncError(null);
    setCache({
      calendars: [],
      selectedCalendarIds: ['primary'],
      defaultTargetCalendarId: 'primary',
      events: [],
      lastSyncedAt: null,
    });
  }, []);

  const visibleGoogleEvents = useMemo(() => {
    const selectedSet = new Set(cache.selectedCalendarIds);
    return cache.events.filter(
      (ev) => !ev.googleCalendarId || selectedSet.has(ev.googleCalendarId)
    );
  }, [cache.events, cache.selectedCalendarIds]);

  const googleCalendarState: GoogleCalendarHookState = useMemo(
    () => ({
      calendars: cache.calendars,
      selectedCalendarIds: cache.selectedCalendarIds,
      defaultTargetCalendarId: cache.defaultTargetCalendarId,
      cachedEventsCount: visibleGoogleEvents.length,
      lastSyncedAt: cache.lastSyncedAt,
      isSyncing,
      syncError,
      hasLiveSession: Boolean(hasActiveGoogleSession && !tokenExpiredNeedsReconnect),
      isConnectedAccount: Boolean(googleUser),
    }),
    [
      cache.calendars,
      cache.defaultTargetCalendarId,
      cache.lastSyncedAt,
      cache.selectedCalendarIds,
      googleUser,
      hasActiveGoogleSession,
      isSyncing,
      syncError,
      tokenExpiredNeedsReconnect,
      visibleGoogleEvents.length,
    ]
  );

  return {
    googleCalendarState,
    googleCalendarEvents: visibleGoogleEvents,
    syncGoogleCalendarNow,
    toggleSelectedCalendar,
    setDefaultTargetCalendar,
    createGoogleEvent,
    updateGoogleEvent,
    removeGoogleEvent,
    resetGoogleCalendarCache,
  };
}
