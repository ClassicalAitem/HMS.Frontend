import React from 'react';
import { Link } from 'react-router-dom';

/** Page greeting or title with its main actions. */
export const PageIntro = ({ title, subtitle, actions }) => (
  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
    <div className="min-w-0">
      <h1 className="text-xl font-semibold capitalize text-base-content sm:text-2xl">{title}</h1>
      {subtitle && <p className="mt-0.5 text-sm text-base-content/65">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 [&_.btn]:rounded-xl">{actions}</div>}
  </div>
);

const StatTile = ({ label, value, hint, icon: Icon, to, highlight, loading }) => {
  const body = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-base-content/75">{label}</span>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${highlight ? 'bg-primary text-primary-content' : 'bg-primary/10 text-primary'}`}>
          <Icon className="h-[1.1rem] w-[1.1rem]" />
        </span>
      </span>
      {loading ? (
        <span className="skeleton mt-1 block h-9 w-16" />
      ) : (
        <span className="mt-1 block text-3xl font-semibold text-base-content">{Number(value || 0).toLocaleString()}</span>
      )}
      <span className="mt-1 block text-xs text-base-content/60">{hint}</span>
    </>
  );
  const box = 'block rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5';
  return to ? (
    <Link to={to} className={`${box} transition-colors hover:border-primary/60`}>{body}</Link>
  ) : (
    <div className={box}>{body}</div>
  );
};

/** Row of headline numbers. A tile with `to` is a link; one without is plain. */
export const StatGrid = ({ stats, loading = false }) => (
  <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${stats.length > 4 ? 'lg:grid-cols-5' : 'xl:grid-cols-4'}`}>
    {stats.map((s) => (
      <StatTile key={s.label} {...s} loading={s.loading ?? loading} />
    ))}
  </div>
);
