import type { Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import type { Weekend } from '../../src/domain/weekendReport';
import type { snapshot, settle } from '../../server/weekend/run';

type Results = Record<'W17' | 'W10', ReturnType<typeof settle>>;
export async function readWeekends(store: Pick<ReturnType<typeof getStore>, 'list' | 'get'>) {
  const keys = new Set((await store.list()).blobs.map((b) => b.key));
  const dates = [
    ...new Set(
      [...keys]
        .filter((k) => /^\d{4}-\d{2}-\d{2}\/(snapshot|missed)$/.test(k))
        .map((k) => k.slice(0, 10)),
    ),
  ].sort();
  const rows: Weekend[] = [];
  for (let i = 0; i < dates.length; i += 6) {
    rows.push(
      ...(await Promise.all(
        dates.slice(i, i + 6).map(async (friday) => {
          if (!keys.has(friday + '/snapshot')) return { friday, missed: true, W17: [], W10: [] };
          const [record, results] = await Promise.all([
            store.get(friday + '/snapshot', { type: 'json' }) as Promise<
              ReturnType<typeof snapshot>
            >,
            keys.has(friday + '/results')
              ? (store.get(friday + '/results', { type: 'json' }) as Promise<Results>)
              : null,
          ]);
          if (record.friday !== friday || record.version !== 'weekend-w17-w10-v1')
            throw Error('Unexpected weekend record');
          const values = (strategy: 'W17' | 'W10') =>
            record[strategy].map((_, index) => results?.[strategy][index]?.net ?? null);
          return { friday, missed: false, W17: values('W17'), W10: values('W10') };
        }),
      )),
    );
  }
  return rows;
}

export default async (request: Request, context: Context) => {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  const name =
    context.deploy.context === 'production' ? 'matchday-weekend-v1' : 'matchday-weekend-test';
  const rows = await readWeekends(getStore({ name, consistency: 'strong' }));
  return Response.json(rows, {
    headers: {
      'Cache-Control': 'public, max-age=60',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=600',
    },
  });
};
