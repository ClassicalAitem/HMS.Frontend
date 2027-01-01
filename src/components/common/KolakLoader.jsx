import HeartbeatLine from '@/components/auth/HeartbeatLine'
import './kolakLoader.css'

const LETTERS = ['K', 'O', 'L', 'A', 'K']

const SIZES = {
  sm: { letter: 'text-2xl', gap: 'gap-1', line: 'h-12 min-w-36' },
  md: { letter: 'text-4xl', gap: 'gap-1.5', line: 'h-16 min-w-52' },
  lg: { letter: 'text-6xl', gap: 'gap-2', line: 'h-20 min-w-72' },
}

/**
 * <KolakLoader />                 -> inline, sits in a card/section while content loads
 * <KolakLoader fullscreen />      -> covers the viewport, use for route/page transitions
 * <KolakLoader size="sm|md|lg" />
 *
 * The heartbeat runs from edge to edge: across the screen, or across the card it sits in.
 */
export const KolakLoader = ({ fullscreen = false, size = 'md', label = 'Loading' }) => {
  const { letter, gap, line } = SIZES[size] || SIZES.md

  return (
    <div
      role="status"
      aria-label={label}
      className={`flex flex-col items-center justify-center overflow-hidden text-primary ${
        fullscreen ? 'fixed inset-0 z-50 bg-base-100' : 'w-full py-10'
      }`}
    >
      <div className={`flex pt-1 ${gap}`}>
        {LETTERS.map((ch, i) => (
          <span key={i} className={`kolak-letter font-bold ${letter}`} style={{ animationDelay: `${i * 0.12}s` }}>
            {ch}
          </span>
        ))}
      </div>

      {fullscreen ? (
        <div className="kolak-beat w-full">
          <HeartbeatLine />
        </div>
      ) : (
        <div className={`kolak-beat mt-2 flex w-full justify-center overflow-hidden ${line}`}>
          {/* The spike keeps its size; the flat line on both sides is long enough for any card */}
          <svg
            aria-hidden="true"
            viewBox="470 0 260 160"
            className="h-full shrink-0 overflow-visible"
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="miter"
            strokeMiterlimit="10"
          >
            <path d="M-5000 80H470L490 62L510 80H540L556 96L590 14L622 146L644 80H680L704 56L730 80H6200" />
          </svg>
        </div>
      )}
    </div>
  )
}

export default KolakLoader
