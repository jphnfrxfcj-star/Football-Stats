import { CalendarDays } from 'lucide-react';
import { locale, t } from '../i18n';

const shift = (iso: string, days: number) => {
  const next = new Date(`${iso}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};

const dayLabel = (iso: string, long: boolean) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale(), {
    weekday: 'short',
    day: 'numeric',
    ...(long ? { month: 'short' } : {}),
    timeZone: 'UTC',
  });

/**
 * The day strip shared by Wedstrijden, Matchanalyse and Odds & kansen: the chosen
 * day with its neighbours, plus a calendar for any other day. With `min` the strip
 * never shows days before it (it starts at `min` instead).
 */
export default function DayPicker({
  date,
  label,
  onChange,
  min,
  max,
}: {
  date: string;
  label: string;
  onChange: (date: string) => void;
  min?: string;
  max?: string;
}) {
  const change = (next: string) => {
    if (next && next !== date) onChange(next);
  };
  const first = min && shift(date, -1) < min ? min : shift(date, -1);
  const days = [0, 1, 2, 3].map((n) => shift(first, n)).filter((d) => !max || d <= max);
  return (
    <>
      <div className="day-strip" role="group" aria-label={t('Kies een dag')}>
        {days.map((iso) => (
          <button
            key={iso}
            type="button"
            className={iso === date ? 'active' : undefined}
            aria-pressed={iso === date}
            onClick={() => change(iso)}
          >
            {t(dayLabel(iso, iso === date))}
          </button>
        ))}
      </div>
      <div className="date-switch">
        <label>
          <CalendarDays size={16} />
          <input
            aria-label={label}
            type="date"
            value={date}
            min={min}
            max={max}
            onChange={(e) => change(e.target.value)}
          />
        </label>
      </div>
    </>
  );
}
