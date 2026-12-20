import type { OrgSeasonReader } from './football-data-org';
import {
  divisions,
  italianClubs,
  frenchClubs,
  germanClubs,
  belgianClubs,
} from '../../src/domain/competitions';
import { FreeFootballProvider, type SourceReader } from './free-football';
import { spanishClubs, spanishSlug } from '../../src/domain/spanish-clubs';
import type { FootballDataProvider } from './provider';
import { ServiceError, sourceUnavailable } from '../errors';
import type { Fixture } from '../../src/domain/models';
export class MultiLeagueProvider implements FootballDataProvider {
  readonly name = 'free-football';
  readonly fixtureIdPrefix = 'free-fixture-';
  readonly statisticsProvider = 'football-data-co-uk';
  readonly label =
    'OpenFootball + Football-Data.co.uk + ESPN · Premier League · La Liga · Serie A · Ligue 1 · Bundesliga · Jupiler Pro League';
  readonly warnings = [
    'Periodieke bronupdates, geen livescores.',
    'Maximaal vijf seizoenen per competitie; gepromoveerde teams kunnen minder historie hebben.',
  ];
  readonly cacheNamespace: string;
  private providers: FreeFootballProvider[];
  constructor(year: number, read?: SourceReader, org?: OrgSeasonReader) {
    this.cacheNamespace = `free-football:multi:v5:${year}`;
    this.providers = divisions.map((d) => new FreeFootballProvider(year, read, d, org));
  }
  private forTeam(slug: string) {
    const groups = [spanishClubs, italianClubs, frenchClubs, germanClubs, belgianClubs];
    const index = groups.findIndex((clubs) =>
      Object.keys(clubs).some((n) => spanishSlug(n) === slug),
    );
    return this.providers[index < 0 ? 0 : index + 1];
  }
  private async leagueRows<T>(
    read: (provider: FreeFootballProvider) => Promise<T[]>,
  ): Promise<T[]> {
    return (
      await Promise.all(
        this.providers.map(async (provider) => {
          try {
            return await read(provider);
          } catch (error) {
            if (
              provider.division !== 'B1' ||
              !(
                sourceUnavailable(error) ||
                (error instanceof ServiceError &&
                  ['SOURCE_TEAM_UNKNOWN', 'SOURCE_FORMAT_CHANGED'].includes(error.code))
              )
            )
              throw error;
            console.warn('Belgian league data unavailable', {
              code: error instanceof ServiceError ? error.code : 'busy',
            });
            return [];
          }
        }),
      )
    ).flat();
  }
  async leagues() {
    return (await Promise.all(this.providers.map((p) => p.leagues()))).flat();
  }
  async fixtures(date: string | readonly string[]) {
    if (Array.isArray(date) && !date.length) return [];
    return (await this.leagueRows((p) => p.fixtures(date))).sort((a, b) =>
      a.kickoff.localeCompare(b.kickoff),
    );
  }
  fixture(id: string) {
    return this.forTeam(id.replace(/^\d{4}-/, '').split('-vs-')[0]).fixture(id);
  }
  history(team: string, cutoff: string) {
    return this.forTeam(team).history(team, cutoff);
  }
  h2h(home: string, away: string, cutoff: string) {
    return this.forTeam(home).h2h(home, away, cutoff);
  }
  matchHistory(home: string, away: string, cutoff: string) {
    return this.forTeam(home).matchHistory(home, away, cutoff);
  }
  async previewData(date: string) {
    return this.leagueRows((p) => p.previewData(date));
  }
  async previewRange(date: string, days: number) {
    return this.leagueRows((p) => p.previewRange(date, days));
  }
  async statistics(f: Fixture) {
    return f.statistics;
  }
  async events() {
    return [];
  }
}
