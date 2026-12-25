import { FaSnowflake } from 'react-icons/fa';
import { useFestive } from '@/hooks/useFestive';
import './festive.css';

const FLAKES = Array.from({ length: 16 }, (_, index) => ({
  left: `${(index * 37 + 5) % 100}%`,
  fontSize: `${10 + (index % 4) * 4}px`,
  animationDuration: `${11 + (index % 5) * 2}s`,
  animationDelay: `${index * -1.7}s`,
}));

/** Light snow over the login pictures at Christmas. */
export const LoginSnow = () => {
  const { season } = useFestive();
  if (season !== 'christmas') return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {FLAKES.map((style) => (
        <FaSnowflake key={style.left} className="festive-flake" style={style} />
      ))}
    </div>
  );
};

/** One line of greeting above the login form. */
export const LoginGreeting = () => {
  const { season, year } = useFestive();
  if (!season) return null;
  return (
    <p className="mb-4 text-lg font-semibold text-base-content">
      {season === 'christmas' ? '🎄 Merry Christmas from Kolak Hospital' : `🎉 Happy New Year ${year}`}
    </p>
  );
};
