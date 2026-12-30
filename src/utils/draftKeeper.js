const open = new Set();
/** One line of requests per draft, so an old save can never land after the draft was removed. */
const lines = new Map();

const inLine = (key, job) => {
  const next = (lines.get(key) || Promise.resolve()).then(job, job);
  const settled = next.catch(() => {});
  lines.set(key, settled);
  settled.then(() => lines.get(key) === settled && lines.delete(key));
  return next;
};

/** A short mark of a text, to see whether a saved record is still the same one. */
export const markOf = (text) => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
};

/**
 * Saves one form while it is typed in and gives the typing back later. Knows nothing about React.
 * onEvent receives: found (unsaved work, safe to put back), changed (unsaved work, but the record or
 * form is no longer the same, so the person must choose), saved, removed and failed.
 */
export class DraftKeeper {
  constructor({ key, api, json, empty = false, getBase, onEvent, wait = 2000, retry = 10000, signedIn = () => true }) {
    Object.assign(this, { key, api, json, empty, getBase, onEvent, wait, retry, signedIn });
    this.untouched = json;
    this.onServer = null;
    this.savedForReal = null;
    this.touched = false;
    this.loaded = false;
    this.closed = false;
    open.add(this);
  }

  async start() {
    this.stopTimer();
    try {
      const draft = await inLine(this.key, () => this.api.get(this.key));
      if (this.closed) return;
      this.loaded = true;
      if (draft) {
        this.onServer = draft.data;
        if (draft.data === this.json) this.untouched = null;
        else if (!this.touched && draft.base === this.getBase()) this.tell('found', draft);
        else this.tell('changed', draft);
      }
      this.plan();
    } catch {
      if (!this.closed) this.timer = setTimeout(() => this.start(), this.retry);
    }
  }

  tell(type, detail) {
    if (!this.closed) this.onEvent({ type, ...detail });
  }

  update(json, empty = false) {
    if (json === this.json && empty === this.empty) return;
    this.json = json;
    this.empty = empty;
    this.touched = true;
    this.plan();
  }

  /** What the server should be told now: 'save', 'remove' or nothing. */
  need() {
    if (!this.loaded || !this.touched || this.json === this.savedForReal) return null;
    if (this.empty || this.json === this.untouched) return this.onServer === null ? null : 'remove';
    return this.json === this.onServer ? null : 'save';
  }

  // The wait starts at the first key press and is not restarted by the next, so long typing is saved too.
  plan(wait = this.wait) {
    if (this.closed || this.timer || !this.need()) return;
    this.timer = setTimeout(() => this.flush(), wait);
  }

  stopTimer() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  flush() {
    if (!this.loaded) return Promise.resolve();
    this.stopTimer();
    return inLine(this.key, async () => {
      const need = this.need();
      if (!need || !this.signedIn()) return;
      const { json } = this;
      try {
        if (need === 'remove') {
          await this.api.remove(this.key);
          this.onServer = null;
          this.tell('removed');
        } else {
          const saved = await this.api.save(this.key, json, this.getBase());
          this.onServer = json;
          this.tell('saved', { savedAt: saved?.savedAt });
        }
        this.plan();
      } catch {
        this.tell('failed');
        this.plan(this.retry);
      }
    });
  }

  /** The work is in the patient's record now, or was thrown away. Later typing is a new draft. */
  clear() {
    this.stopTimer();
    this.savedForReal = this.json;
    return inLine(this.key, async () => {
      this.onServer = null;
      if (this.signedIn()) await this.api.remove(this.key);
    }).catch(() => {
      // It is removed by the server later; the person is told before it is ever put back.
    });
  }

  close({ discard = false } = {}) {
    if (this.closed) return;
    if (discard) this.clear();
    else this.flush();
    this.stopTimer();
    this.closed = true;
    open.delete(this);
  }
}

/** Sends anything typed in the last moments. */
export const flushDrafts = () => Promise.allSettled([...open].map((keeper) => keeper.flush()));
