import { useState } from 'react';
import { isDemo } from '../api';
import { t } from '../i18n';
import PageHeader from './PageHeader';
import RefreshButton from './RefreshButton';
import WeekendPanel from './WeekendPanel';
import './ModelV2Page.css';

export default function ComboTrialPage({ navigate }: { navigate: (path: string) => void }) {
  const [retry, setRetry] = useState(0);
  const refresh = () => setRetry((n) => n + 1);
  return (
    <div className="model-v2-page">
      <PageHeader
        back={{ label: 'Opvolging', onClick: () => navigate('/opvolging') }}
        title="Combiproef"
        subtitle="Virtuele weekendcombi’s, zonder echte inzet."
        actions={
          !isDemo && (
            <RefreshButton label="Combiproef bijwerken" loading={false} onClick={refresh} />
          )
        }
      />
      {isDemo ? (
        <div className="empty-state">
          <h3>{t('Alleen beschikbaar met echte gegevens')}</h3>
        </div>
      ) : (
        <WeekendPanel retry={retry} refresh={refresh} />
      )}
    </div>
  );
}
