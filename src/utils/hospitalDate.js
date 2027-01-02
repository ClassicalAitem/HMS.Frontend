import { serverNow } from './serverClock.js';

const LAGOS_MS = 3_600_000; // Lagos is always UTC+1
const ZONE = 'Africa/Lagos';
const FIELDS = ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds'];
const pad = (number) => String(number).padStart(2, '0');

/**
 * Makes every date in the app hospital time, so nothing depends on how a computer is set:
 * `new Date()` and `Date.now()` are the server's time, and where the computer is set to another time zone,
 * days and hours are still Lagos ones. The computer's own clock stays at `Date.device`.
 */
export const installHospitalDate = (scope = globalThis) => {
  const Device = scope.Date;
  if (Device.device) return;
  const proto = Device.prototype;
  const offsetOf = (month) => new Device(2026, month, 1).getTimezoneOffset();
  const isElsewhere = offsetOf(0) !== -60 || offsetOf(6) !== -60;
  const get = Object.fromEntries(FIELDS.map((field) => [field, proto[`get${field}`]]));

  /** The same date and time of day on the hospital's clock instead of the computer's. */
  const inHospital = (time) => {
    const at = new Device(time);
    const [year, month, date, , hours, minutes, seconds, ms] = FIELDS.map((field) => get[field].call(at));
    return Device.UTC(year, month, date, hours, minutes, seconds, ms) - LAGOS_MS;
  };
  const parse = (text) => {
    const time = Device.parse(text);
    if (!isElsewhere || Number.isNaN(time)) return time;
    // A day alone, or a text that names its own zone, means the same moment everywhere
    if (/^\d{4}(-\d{2}){0,2}$/.test(text) || /(Z|GMT|UTC|[+-]\d{2}:?\d{2})(\s*\(.*\))?$/i.test(String(text).replace(/^\d{4}-\d{2}-\d{2}/, ''))) return time;
    return inHospital(time);
  };

  function HospitalDate(...given) {
    if (!new.target) return new HospitalDate().toString();
    let values = given;
    if (!given.length) values = [serverNow()];
    else if (isElsewhere && given.length > 1) values = [Device.UTC(...given) - LAGOS_MS];
    else if (given.length === 1 && typeof given[0] === 'string') values = [parse(given[0])];
    return Reflect.construct(Device, values, new.target);
  }
  HospitalDate.prototype = proto;
  HospitalDate.now = () => Math.floor(serverNow());
  HospitalDate.parse = parse;
  HospitalDate.UTC = Device.UTC;
  HospitalDate.device = Device;

  const define = (name, value) => Object.defineProperty(proto, name, { value, writable: true, configurable: true });
  define('constructor', HospitalDate);

  if (isElsewhere) {
    const shifted = (date) => new Device(date.getTime() + LAGOS_MS);
    for (const field of FIELDS) {
      define(`get${field}`, function () {
        return shifted(this)[`getUTC${field}`]();
      });
      if (field === 'Day') continue;
      define(`set${field}`, function (...values) {
        const date = shifted(this);
        date[`setUTC${field}`](...values);
        return this.setTime(date.getTime() - LAGOS_MS);
      });
    }
    define('getTimezoneOffset', function () {
      return Number.isNaN(this.getTime()) ? NaN : -60;
    });
    for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
      const original = proto[name];
      define(name, function (locale, options) {
        return original.call(this, locale, { ...options, timeZone: options?.timeZone || ZONE });
      });
    }
    const dayText = (date) => {
      const [, day, month, year] = shifted(date).toUTCString().match(/(\d{2}) (\w{3}) (-?\d+)/);
      return `${shifted(date).toUTCString().slice(0, 3)} ${month} ${day} ${year}`;
    };
    const timeText = (date) =>
      `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} GMT+0100 (West Africa Standard Time)`;
    const orInvalid = (write) =>
      function () {
        return Number.isNaN(this.getTime()) ? 'Invalid Date' : write(this);
      };
    define('toDateString', orInvalid(dayText));
    define('toTimeString', orInvalid(timeText));
    define('toString', orInvalid((date) => `${dayText(date)} ${timeText(date)}`));
  }
  scope.Date = HospitalDate;
};
