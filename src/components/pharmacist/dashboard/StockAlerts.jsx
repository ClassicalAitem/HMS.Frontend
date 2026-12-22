import { Link } from 'react-router-dom';
import useStockAlerts from '@/hooks/useStockAlerts';
import { formatReorderLevel, formatStock } from '@/utils/stockLabel';

const STOCK_PAGE = '/dashboard/pharmacist/Inventory&stocks';
const GROUPS = [
  { kind: 'expired', label: 'Expired, still in stock', color: 'text-error' },
  { kind: 'out', label: 'Finished', color: 'text-error' },
  { kind: 'low', label: 'Running low', color: 'text-warning' },
  { kind: 'expiring', label: 'Expires in 90 days', color: 'text-info' },
];

const detail = (item) => {
  if (item.kinds.includes('expired') && new Date(item.expiryDate).getFullYear() < 2015) {
    return 'The expiry year looks wrong. Correct it';
  }
  if (item.kinds.includes('expired')) return `Expired. Remove ${formatStock(item)} from the shelf`;
  if (item.kinds.includes('out')) return `Finished. Reorder level is ${formatReorderLevel(item)}`;
  const parts = [];
  if (item.kinds.includes('low')) parts.push(`${formatStock(item)} left, reorder at ${formatReorderLevel(item)}`);
  if (item.kinds.includes('expiring')) parts.push(item.daysLeft <= 0 ? 'expires today' : `expires in ${item.daysLeft} days`);
  return parts.join(', ');
};

/** What the pharmacy should reorder or take off the shelf. */
const StockAlerts = () => {
  const alerts = useStockAlerts();
  if (!alerts) return null;
  const { counts, items } = alerts;

  return (
    <div className="space-y-3 border-t border-base-200 pt-4">
      <h3 className="text-sm font-semibold text-base-content">Needs attention</h3>
      {items.length === 0 ? (
        <p className="text-sm text-base-content/65">Nothing is low, finished or close to expiring.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {GROUPS.map(({ kind, label, color }) => (
              <Link
                key={kind}
                to={`${STOCK_PAGE}?show=${kind}`}
                className="rounded-xl border border-base-300 px-3 py-2 hover:border-primary"
              >
                <span className={`block text-xl font-bold ${counts[kind] ? color : 'text-base-content/50'}`}>{counts[kind]}</span>
                <span className="text-xs text-base-content/70">{label}</span>
              </Link>
            ))}
          </div>
          <ul className="max-h-52 divide-y divide-base-200 overflow-y-auto">
            {items.slice(0, 20).map((item) => (
              <li key={item._id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate font-medium">{[item.name, item.strength].filter(Boolean).join(' ')}</span>
                <span className="shrink-0 text-right text-xs text-base-content/70">{detail(item)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default StockAlerts;
