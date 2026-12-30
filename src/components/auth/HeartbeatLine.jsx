/** The heartbeat across the welcome and goodbye screens. The class decides how it moves. */
const HeartbeatLine = ({ className, style }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 1200 160"
    preserveAspectRatio="xMidYMid slice"
    className="my-8 h-32 w-full shrink-0 sm:h-40"
    fill="none"
    stroke="currentColor"
    strokeWidth="4"
    strokeLinecap="round"
    strokeLinejoin="round"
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
