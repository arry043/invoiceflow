export const validationError = (message) => Object.assign(new Error(message), { status: 400 });

export const parsePositiveInteger = (value, name, maximum) => {
  if (!['number', 'string'].includes(typeof value) ||
      (typeof value === 'string' && !/^\d+$/.test(value))) {
    throw validationError(name + ' must be an integer');
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > maximum) {
    throw validationError(name + ' must be between 1 and ' + maximum);
  }
  return n;
};

export const parsePagination = (query, defaultLimit = 20) => ({
  page: parsePositiveInteger(query.page ?? 1, 'page', 100000),
  limit: parsePositiveInteger(query.limit ?? defaultLimit, 'limit', 100),
});

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

const utcMidnight = (year, month, day) => {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  // Reject overflow dates such as 2026-02-30, which Date would roll over.
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day ? date : null;
};

const parseDateBound = (value, name) => {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string') {
    throw validationError(name + ' must be a valid date (YYYY-MM-DD)');
  }
  const dateOnly = DATE_ONLY_PATTERN.exec(value);
  if (dateOnly) {
    const date = utcMidnight(Number(dateOnly[1]), Number(dateOnly[2]), Number(dateOnly[3]));
    if (!date) throw validationError(name + ' must be a valid date (YYYY-MM-DD)');
    return { date, dateOnly: true };
  }
  const dateTime = ISO_DATE_TIME_PATTERN.exec(value);
  if (dateTime &&
      utcMidnight(Number(dateTime[1]), Number(dateTime[2]), Number(dateTime[3])) &&
      Number(dateTime[4]) <= 23 && Number(dateTime[5]) <= 59 &&
      (dateTime[6] === undefined || Number(dateTime[6]) <= 59)) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return { date, dateOnly: false };
  }
  throw validationError(
    name + ' must be a valid date (YYYY-MM-DD) or ISO date-time with a timezone offset'
  );
};

// Statement date filters use UTC calendar days: a date-only startDate begins
// at 00:00:00.000Z on that day and a date-only endDate covers the whole day,
// up to but excluding 00:00:00.000Z on the following day. Full ISO date-time
// values keep their exact instant. Returns undefined when neither is given.
export const parseStatementDateRange = ({ startDate, endDate } = {}) => {
  const start = parseDateBound(startDate, 'startDate');
  const end = parseDateBound(endDate, 'endDate');
  if (!start && !end) return undefined;

  if (start && end) {
    const startMs = start.date.getTime();
    const endMs = end.date.getTime() + (end.dateOnly ? DAY_IN_MS : 0);
    if (end.dateOnly ? startMs >= endMs : startMs > endMs) {
      throw validationError('startDate must be on or before endDate');
    }
  }

  const range = {};
  if (start) range.$gte = start.date;
  if (end) {
    if (end.dateOnly) range.$lt = new Date(end.date.getTime() + DAY_IN_MS);
    else range.$lte = end.date;
  }
  return range;
};

export const validateInvoiceValues = ({ items, taxRate, dueDate }) => {
  if (!Array.isArray(items) || items.length === 0 || items.length > 1000) {
    throw validationError('Invoice must have between 1 and 1000 items');
  }
  if (typeof taxRate !== 'number' || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    throw validationError('Tax rate must be between 0 and 100');
  }
  if ((typeof dueDate !== 'string' && !(dueDate instanceof Date)) || !Number.isFinite(new Date(dueDate).getTime())) {
    throw validationError('Valid due date is required');
  }
  for (const item of items) {
    if (!item || typeof item.description !== 'string' || !item.description.trim() ||
        typeof item.quantity !== 'number' || !Number.isFinite(item.quantity) || item.quantity < 0.01 ||
        typeof item.unitPrice !== 'number' || !Number.isFinite(item.unitPrice) || item.unitPrice < 0 ||
        !Number.isSafeInteger(Math.round(item.unitPrice * 100)) ||
        !Number.isSafeInteger(Math.round(item.quantity * Math.round(item.unitPrice * 100)))) {
      throw validationError('Invalid invoice line item');
    }
  }
};

export const validateTotals = ({ subtotal, taxAmount, total }) => {
  if (![subtotal, taxAmount, total].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw validationError('Invoice amounts exceed supported limits');
  }
};
