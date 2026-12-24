import { ServiceError } from './errors';
export function serverConfig(env: NodeJS.ProcessEnv = process.env) {
  const provider = env.FOOTBALL_PROVIDER?.trim() || 'free-football';
  if (!['free-football', 'api-football'].includes(provider))
    throw new ServiceError(
      'PROVIDER_INVALID',
      'FOOTBALL_PROVIDER moet free-football of api-football zijn.',
    );
  const names = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    ...(provider === 'api-football' ? ['API_FOOTBALL_KEY'] : []),
  ];
  const now = new Date();
  const season = Number(
    env.FOOTBALL_SEASON?.trim() || now.getUTCFullYear() - (now.getUTCMonth() < 6 ? 1 : 0),
  );
  if (!Number.isInteger(season) || season < 2024 || season > now.getUTCFullYear())
    throw new ServiceError(
      'SEASON_INVALID',
      'FOOTBALL_SEASON moet een seizoenstartjaar vanaf 2024 tot het huidige jaar zijn.',
    );
  if (
    provider === 'free-football' &&
    env.SUPPORTED_LEAGUE_ID &&
    ![
      '39',
      'E0',
      '140',
      'SP1',
      '135',
      'I1',
      '61',
      'F1',
      '78',
      'D1',
      '144',
      'B1',
      '88',
      'N1',
      '94',
      'P1',
    ].includes(env.SUPPORTED_LEAGUE_ID)
  )
    throw new ServiceError(
      'LEAGUE_UNSUPPORTED',
      'De gratis bron ondersteunt Premier League, La Liga, Serie A, Ligue 1, Bundesliga, Jupiler Pro League, Eredivisie en Primeira Liga.',
    );
  const missing = names.filter((name) => !env[name]?.trim());
  if (missing.length)
    throw new ServiceError(
      'SERVER_CONFIG_MISSING',
      `Ontbrekende Netlify Functions-instellingen: ${missing.join(', ')}. Sla ze op voor de productieomgeving en deploy opnieuw.`,
    );
  let url: URL;
  try {
    url = new URL(env.SUPABASE_URL!.trim());
  } catch {
    throw new ServiceError(
      'SUPABASE_URL_INVALID',
      'SUPABASE_URL is geen geldige project-URL. Gebruik https://<project>.supabase.co.',
    );
  }
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !['', '/', '/rest/v1', '/rest/v1/'].includes(url.pathname)
  )
    throw new ServiceError(
      'SUPABASE_URL_INVALID',
      'SUPABASE_URL moet de project-URL zijn, zonder API-pad, query of inloggegevens.',
    );
  // The dashboard also exposes /rest/v1 URLs; the SDK adds that path itself.
  return {
    provider,
    season,
    apiKey: env.API_FOOTBALL_KEY?.trim() ?? '',
    supabaseUrl: url.origin,
    supabaseKey: env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
  };
}
