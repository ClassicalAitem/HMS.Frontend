const WORDS = { low: 'Dangerously low', high: 'Dangerously high' };

/** The values that made a result critical, each with the limit it crossed. */
const FindingList = ({ findings = [] }) => (
  <ul className="divide-y divide-base-300 rounded-xl border border-error/40">
    {findings.map((f) => (
      <li key={`${f.test}-${f.value}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
        <span className="text-sm font-medium text-base-content">{f.test}</span>
        <span className="text-right">
          <strong className="text-base font-semibold text-base-content">
            {f.value}{f.unit && !/[a-z%]/i.test(String(f.value)) ? ` ${f.unit}` : ''}
          </strong>
          {WORDS[f.direction] && (
            <span className="ml-2 text-sm text-error">
              {WORDS[f.direction]} (limit {f.limit}{f.unit ? ` ${f.unit}` : ''})
            </span>
          )}
        </span>
      </li>
    ))}
  </ul>
);

export default FindingList;
