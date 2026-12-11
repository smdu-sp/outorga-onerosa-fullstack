import type { GeoSampaLogEntry } from '@/types/geosampa';
import { temConsentimento } from '@/lib/privacidade/consentimento';

export type DevLogSession = {
	id: string;
	ts: number;
	processo: string;
	entries: GeoSampaLogEntry[];
};

const KEY = '__dev_geosampa_logs';
const EVENTO = 'dev-logs-alterado';
const MAX_SESSIONS = 100;

/** Lista vazia estável — snapshot do servidor para useSyncExternalStore. */
export const SEM_DEV_LOGS: DevLogSession[] = [];

// useSyncExternalStore exige o mesmo objeto enquanto nada mudou: cacheia pelo texto cru.
let cacheRaw: string | null = null;
let cacheLista: DevLogSession[] = SEM_DEV_LOGS;

export function loadDevLogSessions(): DevLogSession[] {
	try {
		const raw = localStorage.getItem(KEY);
		if (raw !== cacheRaw) {
			cacheRaw = raw;
			cacheLista = raw ? (JSON.parse(raw) as DevLogSession[]) : SEM_DEV_LOGS;
		}
		return cacheLista;
	} catch {
		return SEM_DEV_LOGS;
	}
}

export function saveDevLogSession(session: DevLogSession): void {
	// localStorage funcional (lib/privacidade/cookies.ts): só com consentimento.
	if (!temConsentimento('funcional')) return;
	try {
		const atualizado = [session, ...loadDevLogSessions()].slice(0, MAX_SESSIONS);
		localStorage.setItem(KEY, JSON.stringify(atualizado));
		window.dispatchEvent(new Event(EVENTO));
	} catch {}
}

export function clearDevLogSessions(): void {
	try {
		localStorage.removeItem(KEY);
		window.dispatchEvent(new Event(EVENTO));
	} catch {}
}

/** Assinatura para useSyncExternalStore: mudanças nesta aba e em outras abas. */
export function assinarDevLogs(aoMudar: () => void): () => void {
	const aoStorage = (e: StorageEvent) => {
		if (e.key === KEY) aoMudar();
	};
	window.addEventListener(EVENTO, aoMudar);
	window.addEventListener('storage', aoStorage);
	return () => {
		window.removeEventListener(EVENTO, aoMudar);
		window.removeEventListener('storage', aoStorage);
	};
}
