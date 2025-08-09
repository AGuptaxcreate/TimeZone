
const FALLBACK_TZS = [
  "UTC", "Europe/London", "Europe/Paris", "Europe/Berlin",
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "Asia/Kolkata", "Asia/Tokyo", "Asia/Shanghai", "Asia/Singapore",
  "Australia/Sydney", "Pacific/Auckland"
];

const el = id => document.getElementById(id);

const sourceTz = el('sourceTz');
const targetTz = el('targetTz');
const datetimeInput = el('datetime');
const form = el('tz-form');
const resultSection = el('result');
const sourceDisplay = el('sourceDisplay');
const targetDisplay = el('targetDisplay');
const copyBtn = el('copyBtn');
const copyMsg = el('copyMsg');
const swapBtn = el('swapBtn');
const nowBtn = el('nowBtn');

// Populate timezone selects
function populateTimezones() {
  let tzs = [];
  if (Intl.supportedValuesOf) {
    try {
      tzs = Intl.supportedValuesOf('timeZone');
    } catch (e) {
      tzs = FALLBACK_TZS;
    }
  } else {
    tzs = FALLBACK_TZS;
  }

  // Put user's guessed local timezone first
  let localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const prefer = [localTz, 'UTC'];
  const unique = Array.from(new Set([...prefer, ...tzs]));

  unique.forEach(tz => {
    const opt1 = new Option(tz, tz);
    const opt2 = new Option(tz, tz);
    sourceTz.appendChild(opt1);
    targetTz.appendChild(opt2);
  });

  // Select sensible defaults
  sourceTz.value = localTz;
  targetTz.value = 'UTC';
}

// Helper: get date parts for an instant (Date or timestamp) in a timezone
function getPartsForInstant(ts, tz) {
  const dtf = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  const parts = dtf.formatToParts(new Date(ts));
  const obj = {};
  parts.forEach(p => {
    if (p.type !== 'literal') obj[p.type] = p.value;
  });
  return {
    year: Number(obj.year),
    month: Number(obj.month),
    day: Number(obj.day),
    hour: Number(obj.hour),
    minute: Number(obj.minute),
    second: Number(obj.second)
  };
}

// Parse `YYYY-MM-DDTHH:mm` (from input[type=datetime-local]) into components
function parseLocalDatetimeInput(s) {
  // Example: "2025-08-09T20:30"
  if (!s) return null;
  const [date, time] = s.split('T');
  if (!date || !time) return null;
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return { year: y, month: m, day: d, hour: hh, minute: mm, second: 0 };
}

// Convert a wall-clock local date/time in a timezone to an absolute timestamp (ms since epoch)
// Approach: binary search for the UTC instant whose local parts in `tz` equal the requested wall-clock parts.
// Works reliably across DST gaps and overlaps. Returns null on failure.
function localWallTimeToTimestamp(wall, tz) {
  // Set search range to the year +/- 1 (safe for typical inputs)
  const year = wall.year;
  const low = Date.UTC(year - 1, 0, 1, 0, 0, 0);
  const high = Date.UTC(year + 1, 11, 31, 23, 59, 59);

  let lo = low, hi = high;
  const target = `${pad(wall.year,4)}-${pad(wall.month,2)}-${pad(wall.day,2)} ${pad(wall.hour,2)}:${pad(wall.minute,2)}:${pad(wall.second,2)}`;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const p = getPartsForInstant(mid, tz);
    const cur = `${pad(p.year,4)}-${pad(p.month,2)}-${pad(p.day,2)} ${pad(p.hour,2)}:${pad(p.minute,2)}:${pad(p.second,2)}`;
    if (cur === target) {
      return mid;
    }
    // Compare lexicographically for monotonicity
    if (cur < target) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  // Not found (shouldn't happen for reasonable input); return null to indicate failure
  return null;
}

function pad(n, len=2) {
  return String(n).padStart(len, '0');
}

function formatInstantInZone(ts, tz) {
  const dtf = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour12: false,
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    timeZoneName: 'short'
  });
  return dtf.format(new Date(ts));
}

function handleConvert(e) {
  if (e) e.preventDefault();
  copyMsg.textContent = '';

  const dtVal = datetimeInput.value;
  const wall = parseLocalDatetimeInput(dtVal);
  if (!wall) {
    alert('Please provide a valid date and time.');
    return;
  }

  const sTz = sourceTz.value;
  const tTz = targetTz.value;

  // Find the instant that corresponds to the wall-clock time in source timezone
  const ts = localWallTimeToTimestamp(wall, sTz);
  if (ts === null) {
    alert('Could not resolve that local time in the specified source timezone (maybe out of range).');
    return;
  }

  // Display source and target formatted strings
  sourceDisplay.textContent = `${pad(wall.year,4)}-${pad(wall.month,2)}-${pad(wall.day,2)} ${pad(wall.hour,2)}:${pad(wall.minute,2)} (${sTz})`;
  targetDisplay.textContent = `${formatInstantInZone(ts, tTz)} (${tTz})`;

  // Store ISO string for easy copying (target instant in ISO)
  copyBtn.dataset.iso = new Date(ts).toISOString();

  resultSection.classList.remove('hidden');
}

// copy ISO to clipboard
async function handleCopy() {
  const iso = copyBtn.dataset.iso;
  if (!iso) return;
  try {
    await navigator.clipboard.writeText(iso);
    copyMsg.textContent = 'Copied!';
    setTimeout(() => copyMsg.textContent = '', 1500);
  } catch (err) {
    copyMsg.textContent = 'Copy failed (browser permissions).';
  }
}

function handleSwap() {
  const a = sourceTz.value;
  sourceTz.value = targetTz.value;
  targetTz.value = a;
  // swap displays if visible
  if (!resultSection.classList.contains('hidden')) {
    const sd = sourceDisplay.textContent;
    sourceDisplay.textContent = targetDisplay.textContent;
    targetDisplay.textContent = sd;
    // swap stored iso
    const iso = copyBtn.dataset.iso;
    copyBtn.dataset.iso = iso; // iso corresponds to previous conversion; leave as-is
  }
}

// Set datetime input to now (local wall-clock)
function handleNow() {
  const now = new Date();
  // local components
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  datetimeInput.value = `${y}-${m}-${d}T${hh}:${mm}`;
}

document.addEventListener('DOMContentLoaded', () => {
  populateTimezones();
  handleNow();

  form.addEventListener('submit', handleConvert);
  copyBtn.addEventListener('click', handleCopy);
  swapBtn.addEventListener('click', handleSwap);
  nowBtn.addEventListener('click', handleNow);
});
