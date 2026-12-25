import { useFestive } from '@/hooks/useFestive';
import './festive.css';

const COLORS = {
  christmas: ['#dc2626', '#f59e0b', '#16a34a', '#2563eb'],
  'new-year': ['#f59e0b', '#fcd34d', '#d97706'],
};
const GAP = 48;
const BULBS = Array.from({ length: 80 }, (_, index) => index);

/** A thin string of lights along the top edge, just in front of the header. Clicks go through it and it never prints. */
const FestiveLights = () => {
  const { season } = useFestive();
  if (!season) return null;
  const colors = COLORS[season];

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[61] h-4 overflow-hidden print:hidden">
      <svg width={BULBS.length * GAP} height="16" className="block max-w-none">
        <path
          d={`M0 0 ${BULBS.map(() => `q${GAP / 2} 8 ${GAP} 0`).join(' ')}`}
          fill="none"
          stroke="#166534"
          strokeWidth="1.5"
        />
        {BULBS.map((index) => (
          <ellipse
            key={index}
            className="festive-bulb"
            style={{ animationDelay: `${(index % 4) * -0.7}s` }}
            cx={index * GAP + GAP / 2}
            cy="8.5"
            rx="3"
            ry="4.5"
            fill={colors[index % colors.length]}
          />
        ))}
      </svg>
    </div>
  );
};

export default FestiveLights;
