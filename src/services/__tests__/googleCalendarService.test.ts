import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildGoogleCalendarEventBody,
  clearGoogleCalendarCache,
  loadGoogleCalendarCache,
  mapGoogleEventToLocal,
  saveGoogleCalendarCache,
} from '../googleCalendarService';

const memoryStorage = (() => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
})();

vi.stubGlobal('localStorage', memoryStorage);

describe('googleCalendarService', () => {
  beforeEach(() => {
    memoryStorage.clear();
  });

  it('maps Google Calendar events preserving recurrence id, calendar summary, and writability', () => {
    const mapped = mapGoogleEventToLocal(
      {
        id: 'evt-123_20261210',
        status: 'confirmed',
        summary: 'Reunião semanal',
        description: 'Pauta de sprint',
        location: 'Google Meet',
        recurringEventId: 'evt-123',
        start: { dateTime: '2026-12-10T10:00:00-03:00' },
        end: { dateTime: '2026-12-10T11:00:00-03:00' },
        htmlLink: 'https://calendar.google.com/event?eid=123',
      },
      'primary',
      'Agenda Principal',
      'owner'
    );

    expect(mapped).toMatchObject({
      id: 'gcal:primary:evt-123_20261210',
      summary: 'Reunião semanal',
      source: 'google',
      editable: true,
      googleCalendarId: 'primary',
      googleEventId: 'evt-123_20261210',
      googleRecurringEventId: 'evt-123',
      calendarSummary: 'Agenda Principal',
    });

    const cancelled = mapGoogleEventToLocal(
      { id: 'evt-cancelled', status: 'cancelled', start: { date: '2026-12-11' } },
      'primary'
    );
    expect(cancelled).toBeNull();
  });

  it('builds exclusive next-day end.date for all-day Google Calendar events', () => {
    const body = buildGoogleCalendarEventBody({
      summary: 'Viagem',
      allDay: true,
      date: '2026-12-24',
      startDateTime: '',
      endDateTime: '',
    });

    expect(body.start).toEqual({ date: '2026-12-24' });
    expect(body.end).toEqual({ date: '2026-12-25' });
  });

  it('persists and clears offline Google Calendar snapshot without tokens', () => {
    saveGoogleCalendarCache({
      calendars: [{ id: 'primary', summary: 'Principal', primary: true, accessRole: 'owner' }],
      selectedCalendarIds: ['primary'],
      defaultTargetCalendarId: 'primary',
      events: [
        {
          id: 'gcal:primary:1',
          summary: 'Consulta',
          start: { date: '2026-12-15' },
          end: { date: '2026-12-15' },
          source: 'google',
          googleCalendarId: 'primary',
          googleEventId: '1',
        },
      ],
      lastSyncedAt: '2026-12-04T10:00:00Z',
    });

    const loaded = loadGoogleCalendarCache();
    expect(loaded.events).toHaveLength(1);
    expect(loaded.calendars[0].summary).toBe('Principal');

    clearGoogleCalendarCache();
    expect(loadGoogleCalendarCache().events).toHaveLength(0);
  });
});
