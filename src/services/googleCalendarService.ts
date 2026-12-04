import {
  GoogleCalendarCacheSnapshot,
  GoogleCalendarMeta,
  LocalCalendarEvent,
} from '../types';

const GOOGLE_CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const GOOGLE_CALENDAR_CACHE_KEY = 'lifeedy_google_calendar_cache_v1';

export class GoogleCalendarAuthError extends Error {
  constructor(
    message = 'Sessão do Google Agenda expirada ou sem permissão. Reconecte sua conta Google.'
  ) {
    super(message);
    this.name = 'GoogleCalendarAuthError';
  }
}

export interface GoogleCalendarEventInput {
  summary: string;
  description?: string;
  location?: string;
  startDateTime: string;
  endDateTime: string;
  allDay?: boolean;
  date?: string;
}

interface RawGoogleCalendarListItem {
  id?: string;
  summary?: string;
  summaryOverride?: string;
  backgroundColor?: string;
  primary?: boolean;
  accessRole?: GoogleCalendarMeta['accessRole'];
  selected?: boolean;
  hidden?: boolean;
}

interface RawGoogleCalendarEvent {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  recurringEventId?: string;
  start?: {
    date?: string;
    dateTime?: string;
    timeZone?: string;
  };
  end?: {
    date?: string;
    dateTime?: string;
    timeZone?: string;
  };
}

function addOneDayIso(dateStr: string): string {
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return clean;
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

async function parseGoogleApiError(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as {
      error?: { message?: string; status?: string };
    };
    const msg = json?.error?.message?.trim();
    if (msg) return msg;
  } catch {
    // ignore non-json error body
  }
  return fallback;
}

export function buildGoogleCalendarEventBody(input: GoogleCalendarEventInput): {
  summary: string;
  description?: string;
  location?: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
} {
  const timeZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'
      : 'America/Sao_Paulo';

  const summary = input.summary.trim() || 'Compromisso';
  const description = input.description?.trim() || undefined;
  const location = input.location?.trim() || undefined;

  if (input.allDay && input.date) {
    const startDate = input.date.slice(0, 10);
    return {
      summary,
      ...(description ? { description } : {}),
      ...(location ? { location } : {}),
      start: { date: startDate },
      end: { date: addOneDayIso(startDate) },
    };
  }

  return {
    summary,
    ...(description ? { description } : {}),
    ...(location ? { location } : {}),
    start: { dateTime: input.startDateTime, timeZone },
    end: { dateTime: input.endDateTime, timeZone },
  };
}

export function mapGoogleEventToLocal(
  raw: RawGoogleCalendarEvent,
  calendarId: string,
  calendarSummary = 'Google Agenda',
  accessRole?: GoogleCalendarMeta['accessRole']
): LocalCalendarEvent | null {
  if (!raw || !raw.id || raw.status === 'cancelled') return null;
  const hasStart = Boolean(raw.start?.date || raw.start?.dateTime);
  if (!hasStart) return null;

  const isWritable = accessRole === 'owner' || accessRole === 'writer';

  return {
    id: `gcal:${calendarId}:${raw.id}`,
    summary: (raw.summary || '').trim() || '(Sem título)',
    description: raw.description || undefined,
    location: raw.location || undefined,
    start: raw.start?.dateTime
      ? { dateTime: raw.start.dateTime }
      : { date: raw.start?.date?.slice(0, 10) },
    end: raw.end?.dateTime
      ? { dateTime: raw.end.dateTime }
      : { date: raw.end?.date?.slice(0, 10) || raw.start?.date?.slice(0, 10) },
    status: raw.status || 'confirmed',
    calendarId,
    calendarSummary,
    eventCategory: 'event',
    source: 'google',
    editable: isWritable,
    googleCalendarId: calendarId,
    googleEventId: raw.id,
    googleRecurringEventId: raw.recurringEventId || undefined,
    htmlLink: raw.htmlLink || undefined,
  };
}

export async function listGoogleCalendars(
  accessToken: string
): Promise<GoogleCalendarMeta[]> {
  const url = `${GOOGLE_CALENDAR_API_BASE}/users/me/calendarList?minAccessRole=reader&showHidden=false`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new GoogleCalendarAuthError();
  }
  if (res.status === 403) {
    throw new GoogleCalendarAuthError(
      'Permissão do Google Agenda não concedida nesta conta. Reconecte e autorize o acesso à agenda.'
    );
  }
  if (!res.ok) {
    throw new Error(
      await parseGoogleApiError(res, 'Não foi possível listar seus calendários do Google.')
    );
  }

  const data = (await res.json()) as { items?: RawGoogleCalendarListItem[] };
  const items = Array.isArray(data.items) ? data.items : [];

  return items
    .filter((item): item is RawGoogleCalendarListItem & { id: string } =>
      Boolean(item && typeof item.id === 'string' && item.id.trim())
    )
    .map((item) => ({
      id: item.id,
      summary: (item.summaryOverride || item.summary || item.id).trim(),
      backgroundColor: item.backgroundColor || undefined,
      primary: Boolean(item.primary),
      accessRole: item.accessRole,
    }))
    .sort((a, b) => {
      if (Boolean(a.primary) !== Boolean(b.primary)) return a.primary ? -1 : 1;
      return a.summary.localeCompare(b.summary, 'pt-BR');
    });
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  calendarId: string,
  timeMinIso: string,
  timeMaxIso: string,
  calendarSummary = 'Google Agenda',
  accessRole?: GoogleCalendarMeta['accessRole']
): Promise<LocalCalendarEvent[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
  });

  const url = `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(
    calendarId
  )}/events?${params.toString()}`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new GoogleCalendarAuthError();
  }
  if (res.status === 403) {
    throw new GoogleCalendarAuthError(
      'Sem permissão para ler este calendário do Google. Reconecte sua conta.'
    );
  }
  if (!res.ok) {
    throw new Error(
      await parseGoogleApiError(
        res,
        `Não foi possível carregar eventos de "${calendarSummary}".`
      )
    );
  }

  const data = (await res.json()) as { items?: RawGoogleCalendarEvent[] };
  const items = Array.isArray(data.items) ? data.items : [];

  return items
    .map((item) => mapGoogleEventToLocal(item, calendarId, calendarSummary, accessRole))
    .filter((ev): ev is LocalCalendarEvent => Boolean(ev));
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  input: GoogleCalendarEventInput,
  calendarSummary = 'Google Agenda'
): Promise<LocalCalendarEvent> {
  const url = `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(
    calendarId
  )}/events`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildGoogleCalendarEventBody(input)),
  });

  if (res.status === 401) {
    throw new GoogleCalendarAuthError();
  }
  if (res.status === 403) {
    throw new GoogleCalendarAuthError(
      'Permissão insuficiente para criar eventos nesta agenda do Google.'
    );
  }
  if (!res.ok) {
    throw new Error(
      await parseGoogleApiError(res, 'Não foi possível criar o evento no Google Agenda.')
    );
  }

  const created = (await res.json()) as RawGoogleCalendarEvent;
  const mapped = mapGoogleEventToLocal(created, calendarId, calendarSummary, 'owner');
  if (!mapped) {
    throw new Error('O Google Agenda não retornou os dados completos do evento criado.');
  }
  return mapped;
}

export async function updateGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  googleEventId: string,
  input: GoogleCalendarEventInput,
  calendarSummary = 'Google Agenda'
): Promise<LocalCalendarEvent> {
  const url = `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(
    calendarId
  )}/events/${encodeURIComponent(googleEventId)}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildGoogleCalendarEventBody(input)),
  });

  if (res.status === 401) {
    throw new GoogleCalendarAuthError();
  }
  if (res.status === 403) {
    throw new GoogleCalendarAuthError(
      'Permissão insuficiente para editar eventos nesta agenda do Google.'
    );
  }
  if (!res.ok) {
    throw new Error(
      await parseGoogleApiError(res, 'Não foi possível atualizar o evento no Google Agenda.')
    );
  }

  const updated = (await res.json()) as RawGoogleCalendarEvent;
  const mapped = mapGoogleEventToLocal(updated, calendarId, calendarSummary, 'owner');
  if (!mapped) {
    throw new Error('O Google Agenda não retornou o evento atualizado.');
  }
  return mapped;
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  googleEventId: string
): Promise<void> {
  const url = `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(
    calendarId
  )}/events/${encodeURIComponent(googleEventId)}`;

  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new GoogleCalendarAuthError();
  }
  if (res.status === 403) {
    throw new GoogleCalendarAuthError(
      'Permissão insuficiente para excluir eventos nesta agenda do Google.'
    );
  }
  // 204 No Content or 410 Gone both mean the event no longer exists remotely
  if (!res.ok && res.status !== 410) {
    throw new Error(
      await parseGoogleApiError(res, 'Não foi possível excluir o evento no Google Agenda.')
    );
  }
}

export function loadGoogleCalendarCache(): GoogleCalendarCacheSnapshot {
  const empty: GoogleCalendarCacheSnapshot = {
    calendars: [],
    selectedCalendarIds: ['primary'],
    defaultTargetCalendarId: 'primary',
    events: [],
    lastSyncedAt: null,
  };
  try {
    const raw = localStorage.getItem(GOOGLE_CALENDAR_CACHE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<GoogleCalendarCacheSnapshot>;
    const calendars = Array.isArray(parsed.calendars)
      ? parsed.calendars.filter(
          (c): c is GoogleCalendarMeta =>
            Boolean(c && typeof c.id === 'string' && typeof c.summary === 'string')
        )
      : [];
    const selectedCalendarIds = Array.isArray(parsed.selectedCalendarIds)
      ? parsed.selectedCalendarIds.filter((id): id is string => typeof id === 'string' && Boolean(id))
      : calendars.length > 0
      ? calendars.filter((c) => c.primary).map((c) => c.id)
      : ['primary'];
    const events = Array.isArray(parsed.events)
      ? parsed.events.filter(
          (ev): ev is LocalCalendarEvent =>
            Boolean(
              ev &&
                typeof ev.id === 'string' &&
                typeof ev.summary === 'string' &&
                ev.source === 'google'
            )
        )
      : [];

    return {
      calendars,
      selectedCalendarIds: selectedCalendarIds.length > 0 ? selectedCalendarIds : ['primary'],
      defaultTargetCalendarId:
        typeof parsed.defaultTargetCalendarId === 'string' && parsed.defaultTargetCalendarId
          ? parsed.defaultTargetCalendarId
          : 'primary',
      events,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return empty;
  }
}

export function saveGoogleCalendarCache(snapshot: GoogleCalendarCacheSnapshot): void {
  try {
    localStorage.setItem(GOOGLE_CALENDAR_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export function clearGoogleCalendarCache(): void {
  try {
    localStorage.removeItem(GOOGLE_CALENDAR_CACHE_KEY);
  } catch {
    // ignore
  }
}
