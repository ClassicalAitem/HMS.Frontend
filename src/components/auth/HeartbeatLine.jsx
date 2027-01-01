/**
 * The heartbeat across the welcome, goodbye and loading screens. The class decides how it moves.
 * Its height follows the width, so the tips of the spike are never cut off on a wide screen.
 */
const HeartbeatLine = ({ className, style }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 1200 160"
    preserveAspectRatio="xMidYMid slice"
    className="my-8 aspect-[15/2] min-h-32 w-full shrink-0 sm:min-h-40"
    fill="none"
    stroke="currentColor"
    strokeWidth="4"
    strokeLinecap="round"
    strokeLinejoin="miter"
    strokeMiterlimit="10"
  >
    <path
      className={className}
      style={style}
      pathLength="1"
      d="M0 80H470L490 62L510 80H540L556 96L590 14L622 146L644 80H680L704 56L730 80H1200"
    />
  </svg>
);

export default HeartbeatLine;
