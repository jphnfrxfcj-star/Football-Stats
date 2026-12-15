import { championsEnabled, refreshChampions } from '../../server/champions';
import { fetchChampions } from '../../server/providers/champions';
import { Repository } from '../../server/repositories/supabase';
import { serverConfig } from '../../server/config';

import { validRefreshToken } from '../../server/nightly-refresh';
import {
  programDate,
  programPrewarmEnabled,
  runProgramPrewarm,
} from '../../server/program-prewarm';

export default async (request: Request) => {
  if (
    request.method !== 'POST' ||
    !validRefreshToken(
      request.headers.get('authorization'),
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
    )
  ) {
    console.warn('Program preparation invocation rejected');
    return;
  }
  if (!programPrewarmEnabled()) return;
  try {
    const report = await runProgramPrewarm();
    console.log('Program preparation complete', report);
  } finally {
    if (championsEnabled()) {
      try {
        const { supabaseUrl, supabaseKey, season } = serverConfig();
        const result = await refreshChampions(
          new Repository(supabaseUrl, supabaseKey),
          season,
          programDate(),
          () => fetchChampions(season, process.env.FOOTBALL_DATA_ORG_KEY!.trim()),
        );
        if (result) console.log('Champions League prepared', result);
      } catch {
        console.warn('Champions League cache unavailable');
      }
    }
  }
};
