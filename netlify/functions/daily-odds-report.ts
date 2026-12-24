import type { Context } from '@netlify/functions';
import { dailyStatus, dailyStore } from '../../server/friday/daily';

export default async (request: Request, context: Context) => {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  return Response.json(await dailyStatus(dailyStore(context.deploy.context)), {
    headers: {
      'Cache-Control': 'public, max-age=60',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=300',
    },
  });
};
