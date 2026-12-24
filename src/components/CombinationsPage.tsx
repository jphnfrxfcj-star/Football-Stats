import DayPicker from './DayPicker';
import PageHeader from './PageHeader';
import { t } from '../i18n';
import { useState } from 'react';
import { today } from '../demo/data';
import ComboFinder from './ComboFinder';
import ComboHistory from './ComboHistory';
import { useComboHistory } from './useComboHistory';
export default function CombinationsPage({ navigate }: { navigate: (path: string) => void }) {
  const [date, setDate] = useState(today());
  const archive = useComboHistory();
  return (
    <div className="combinations-page">
      <PageHeader
        title="Combivoorstellen"
        subtitle="Vergelijk compacte voorstellen met verschillende markten en wedstrijden."
      />
      <div className="filters odds-days">
        <DayPicker
          date={date}
          label={t('Startdatum combivoorstellen')}
          min={today()}
          onChange={setDate}
        />
      </div>
      <ComboFinder
        key={date}
        date={date}
        navigate={navigate}
        onSave={archive.add}
        onRemove={archive.remove}
        storageError={archive.error}
        savedCombos={archive.combos}
        compact
      />
      <ComboHistory
        combos={archive.combos}
        error={archive.error}
        remove={archive.remove}
        navigate={navigate}
      />
    </div>
  );
}
