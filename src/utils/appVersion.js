/** The main file of a build. Its name changes with every release. */
export const mainFileOf = (html) => String(html || '').match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1] || '';

/** True when the site now serves a different build, which this tab has not already reloaded for. */
export const isNewBuild = (running, served, triedBefore) =>
  Boolean(running && served) && running !== served && served !== triedBefore;
