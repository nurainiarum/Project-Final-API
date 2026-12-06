'use strict';

const PALU_LAT = -0.9;
const PALU_LON = 119.87;
const TIMEOUT_MS = 4000;

const holidayCache = new Map();
let customFetcher = null;

/**
 * Mengizinkan penggantian implementasi fetch saat unit test agar tidak bergantung pada internet.
 */
exports.setFetcher = (fn) => {
  customFetcher = fn;
};

exports.clearCache = () => {
  holidayCache.clear();
};

/**
 * Melakukan HTTP GET JSON dengan AbortController timeout.
 * Mengembalikan null bila gagal, timeout, atau status non-2xx.
 */
async function safeFetch(url, timeoutMs = TIMEOUT_MS) {
  const fetcher = customFetcher || globalThis.fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetcher(url, {
      headers: { Accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (!res || !res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

exports.safeFetch = safeFetch;

/**
 * Mengambil data hari libur nasional Indonesia dari Nager.Date dengan cache per tahun.
 */
exports.getHoliday = async (dateStr) => {
  if (!dateStr) {
    return { source: 'Nager.Date', available: false, isHoliday: false, holidayName: null, reason: 'Deadline belum diatur' };
  }

  const year = new Date(`${dateStr}T00:00:00Z`).getUTCFullYear();
  let list = holidayCache.get(year);

  if (!list) {
    const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/ID`;
    const fetched = await safeFetch(url);
    if (!Array.isArray(fetched)) {
      return {
        source: 'Nager.Date',
        available: false,
        isHoliday: false,
        holidayName: null,
        reason: 'Layanan Nager.Date tidak dapat dijangkau atau timeout',
      };
    }
    list = fetched;
    holidayCache.set(year, list);
  }

  const match = list.find((h) => h.date === dateStr) || null;
  const targetMs = new Date(`${dateStr}T00:00:00Z`).getTime();
  const nearbyHolidays = list
    .map((h) => ({ ...h, diff: Math.abs(new Date(`${h.date}T00:00:00Z`).getTime() - targetMs) }))
    .sort((a, b) => a.diff - b.diff)
    .slice(0, 3)
    .map(({ date, localName, name }) => ({ date, localName, name }));

  return {
    source: 'Nager.Date',
    available: true,
    isHoliday: Boolean(match),
    holidayName: match ? match.localName : null,
    nearbyHolidays,
  };
};

/**
 * Mengambil prakiraan cuaca harian Kota Palu dari Open-Meteo pada tanggal deadline.
 */
exports.getWeather = async (dateStr) => {
  if (!dateStr) {
    return {
      source: 'Open-Meteo',
      location: 'Palu, Sulawesi Tengah',
      available: false,
      reason: 'Deadline belum diatur',
    };
  }

  const today = new Date();
  const startOfToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const targetMs = new Date(`${dateStr}T00:00:00Z`).getTime();
  const diffDays = Math.round((targetMs - startOfToday) / 86400000);

  if (diffDays < -2 || diffDays > 15) {
    return {
      source: 'Open-Meteo',
      location: 'Palu, Sulawesi Tengah',
      available: false,
      reason: 'Tanggal deadline di luar rentang prakiraan harian Open-Meteo',
    };
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${PALU_LAT}&longitude=${PALU_LON}` +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    `&timezone=Asia%2FMakassar&start_date=${dateStr}&end_date=${dateStr}`;

  const data = await safeFetch(url);
  if (!data || !data.daily || !Array.isArray(data.daily.time) || !data.daily.time.length) {
    return {
      source: 'Open-Meteo',
      location: 'Palu, Sulawesi Tengah',
      available: false,
      reason: 'Layanan Open-Meteo tidak dapat dijangkau atau data tidak tersedia',
    };
  }

  return {
    source: 'Open-Meteo',
    location: 'Palu, Sulawesi Tengah',
    available: true,
    date: data.daily.time[0],
    weatherCode: data.daily.weather_code?.[0] ?? null,
    temperatureMax: data.daily.temperature_2m_max?.[0] ?? null,
    temperatureMin: data.daily.temperature_2m_min?.[0] ?? null,
    precipitationProbability: data.daily.precipitation_probability_max?.[0] ?? null,
  };
};
