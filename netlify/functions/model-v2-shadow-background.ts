import { runModelV2Shadow, validShadowToken } from '../../server/model-v2/run';
export default async (request: Request) => {
  if (
    request.method !== 'POST' ||
    !validShadowToken(
      request.headers.get('authorization'),
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
    )
  ) {
    console.warn('Model 2.0 invocation rejected');
    return;
  }
  const report = await runModelV2Shadow();
  console.log('Model 2.0 shadow run complete', report);
};
