import type { Context } from '@netlify/functions';
import { runFriday, slotAt, storeName } from '../../server/friday/run';
import { notifyAll, pushStore } from '../../server/push';
import { token, valid } from '../../server/weekend/run';

export default async (request: Request, context: Context) => {
  const slot = slotAt(Date.now());
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (
    !slot ||
    !secret ||
    request.method !== 'POST' ||
    process.env.DEMO_MODE !== 'false' ||
    process.env.FRIDAY_TRIAL === 'false' ||
    !valid(request.headers.get('authorization'), token(secret, slot.friday, 'friday-' + slot.mode))
  )
    return;
  const target = context.deploy.context;
  await runFriday(slot, target, (matches) =>
    notifyAll(
      pushStore(storeName(target)),
      {
        title: 'De weekendlijst staat klaar',
        body: `${matches} ${matches === 1 ? 'wedstrijd' : 'wedstrijden'} om te beoordelen vóór de aftrap.`,
        path: '/weekend',
      },
      secret,
    ),
  );
};
