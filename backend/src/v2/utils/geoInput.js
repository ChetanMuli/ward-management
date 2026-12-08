function emptyToNull(v) {
  return v === '' || v == null ? null : String(v).trim() || null;
}

function cleanCoord(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || Math.abs(n) < 1e-4) return null;
  return n;
}

function pairCoords(lat, lng) {
  const latitude = cleanCoord(lat);
  const longitude = cleanCoord(lng);
  if (latitude == null || longitude == null) return { latitude: null, longitude: null };
  return { latitude, longitude };
}

module.exports = { emptyToNull, cleanCoord, pairCoords };
