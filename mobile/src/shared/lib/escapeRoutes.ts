import { ESCAPE_ROUTES } from '../constants/session';
import { EscapeRoute, SessionData, UserPreferences } from '../types';

const KNOWN_ESCAPE_ROUTES = new Set<EscapeRoute>(ESCAPE_ROUTES);

export function isKnownEscapeRoute(route: unknown): route is EscapeRoute {
  return typeof route === 'string' && KNOWN_ESCAPE_ROUTES.has(route as EscapeRoute);
}

export function normalizeEscapeRoutes(routes?: readonly unknown[]): EscapeRoute[] {
  const seen = new Set<EscapeRoute>();
  const normalized: EscapeRoute[] = [];
  for (const route of routes || []) {
    if (!isKnownEscapeRoute(route) || route === 'None' || seen.has(route)) continue;
    seen.add(route);
    normalized.push(route);
  }
  return normalized;
}

export function getDefaultEscapeRoutes(preferences?: UserPreferences): EscapeRoute[] {
  const savedRoutes = normalizeEscapeRoutes(preferences?.defaultEscapeRoutes);
  if (savedRoutes.length > 0) return savedRoutes;
  return normalizeEscapeRoutes([preferences?.defaultEscapeRoute]);
}

export function buildDefaultEscapeRoutePatch(routes: readonly EscapeRoute[]): Pick<UserPreferences, 'defaultEscapeRoute' | 'defaultEscapeRoutes'> {
  const normalized = normalizeEscapeRoutes(routes);
  return {
    defaultEscapeRoute: normalized[0],
    defaultEscapeRoutes: normalized.length > 0 ? normalized : undefined,
  };
}

export function orderEscapeRoutesForPicker(preferences?: UserPreferences) {
  const usualRoutes = getDefaultEscapeRoutes(preferences);
  const usual = usualRoutes.filter(route => route !== 'None');
  const more = ESCAPE_ROUTES.filter(route => route !== 'None' && !usual.includes(route));
  return { usual, more };
}

export function getActualEscapeRoutes(session: SessionData): Exclude<EscapeRoute, 'None'>[] {
  const routes = normalizeEscapeRoutes(session.actualEscapeRoutes);
  if (routes.length > 0) return routes as Exclude<EscapeRoute, 'None'>[];
  return normalizeEscapeRoutes([session.actualEscapeRoute]) as Exclude<EscapeRoute, 'None'>[];
}
