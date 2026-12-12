// Heat and cold warnings from Open-Meteo (free, no key). Cached for the day; never blocks a call.

export const CITIES = {
  Delhi: [28.61, 77.21], Mumbai: [19.08, 72.88], Lucknow: [26.85, 80.95], Jaipur: [26.91, 75.79],
  Patna: [25.59, 85.14], Bhopal: [23.26, 77.41], Kolkata: [22.57, 88.36], Chennai: [13.08, 80.27],
  Hyderabad: [17.39, 78.49], Bengaluru: [12.97, 77.59], Ahmedabad: [23.03, 72.58], Pune: [18.52, 73.86],
  Nagpur: [21.15, 79.09], Varanasi: [25.32, 82.97], Shimla: [31.1, 77.17],
};

export const HOT = 40;
export const COLD = 8;

const cache = new Map(); // town -> { day, max, min }

const dayOf = () => new Date().toISOString().slice(0, 10);

export async function refreshWeather(town) {
  const at = CITIES[town];
  if (!at) return null;
  const hit = cache.get(town);
  if (hit && hit.day === dayOf()) return hit;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${at[0]}&longitude=${at[1]}&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = (await res.json()).daily;
    const out = { day: dayOf(), max: d.temperature_2m_max[0], min: d.temperature_2m_min[0] };
    cache.set(town, out);
    return out;
  } catch (err) {
    console.error('Weather lookup failed:', err.message);
    return hit || null;
  }
}

// 'hot' | 'cold' | null. An override lets a demo show the warning on any day.
export function weatherKind(elder) {
  const forced = elder.weatherOverride || process.env.FORCE_WEATHER;
  if (forced === 'hot' || forced === 'cold') return forced;
  const w = cache.get(elder.town);
  if (!w) return null;
  if (w.max >= HOT) return 'hot';
  if (w.min <= COLD) return 'cold';
  return null;
}

export const weatherNow = (elder) => cache.get(elder.town) || null;
