import { parse } from 'csv-parse/sync';
import { downloadSource, type SourceDocument, type SourceReader } from './free-football';

type Cached = <T>(key: string, ttl: number, load: () => Promise<T>) => Promise<T>;

// Exactly what normalizeCsv reads. A season file has over a hundred more columns, nearly
// all of them prices, and every match analysis needs five seasons.
const columns = ['Div', 'Date', 'Time', 'HomeTeam', 'AwayTeam', 'FTHG', 'FTAG', 'HTHG', 'HTAG'];
for (const metric of ['S', 'ST', 'C', 'F', 'Y', 'R']) columns.push('H' + metric, 'A' + metric);

const cell = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
/** The same rows without the unused columns. An unreadable file stays as it is. */
export function trimResults(document: SourceDocument): SourceDocument {
  try {
    const [header, ...rows] = parse(document.text, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
    }) as string[][];
    const kept = columns.map((name) => header.indexOf(name)).filter((index) => index >= 0);
    return {
      ...document,
      text: [header, ...rows]
        .map((row) => kept.map((index) => cell(row[index] ?? '')).join(','))
        .join('\n'),
    };
  } catch {
    // The normal reading reports what is wrong with the format.
    return document;
  }
}
const resultsFile = /^https:\/\/www\.football-data\.co\.uk\/mmz4281\/\d{4}\/[A-Z0-9]+\.csv$/;

/**
 * One shared copy per source. A results file also gets a copy with only the results and
 * statistics, about a tenth of its size. The full file stays available for the price models.
 */
export function sourceReader(
  cached: Cached,
  download: (url: string) => Promise<SourceDocument> = downloadSource,
): SourceReader {
  const source = (url: string, ttl: number) =>
    cached(`free-football:source:v1:${url}`, ttl, () => download(url));
  return (url, ttl) =>
    resultsFile.test(url)
      ? cached(`free-football:results:v1:${url}`, ttl, async () =>
          trimResults(await source(url, ttl)),
        )
      : source(url, ttl);
}
