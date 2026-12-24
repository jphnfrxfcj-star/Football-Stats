import type { Config, Context } from '@netlify/functions';
import handler from './api';

// Tijdelijk meetpunt, niet samenvoegen.
export const config: Config = { region: 'fra', path: '/meet/fra/*' };
export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  url.pathname = url.pathname.replace('/meet/fra', '/api');
  const response = await handler(new Request(url, request), context);
  response.headers.set('x-regio', process.env.AWS_REGION ?? 'onbekend');
  response.headers.set('Netlify-CDN-Cache-Control', 'no-store');
  response.headers.set('Cache-Control', 'no-store');
  return response;
};
