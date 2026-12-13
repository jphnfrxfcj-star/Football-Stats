import { readFile } from 'node:fs/promises';
import { evaluateCohort } from './validation.mjs';

const file = process.argv[2];
if (!file)
  throw new Error('Usage: node scripts/model-v2/validation-report.mjs AUDITED_EXPORT.json');
const plan = JSON.parse(
  await readFile(new URL('../../docs/model-v2/v1/planning.json', import.meta.url)),
);
const { records, market, review } = JSON.parse(await readFile(file));
const result = evaluateCohort(records, market, plan, review);
// Until independent register reconciliation and closure, expose operations only.
const { decision, completed, missed, excluded, modelHash } = result;
console.log(
  JSON.stringify(
    completed
      ? result
      : { market, modelHash, decision, completed, missed, excluded, registered: records.length },
    null,
    2,
  ),
);
