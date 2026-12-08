// Temporada = semestre de creación en hora de México.
// Ene–Jun -> AAAA1 (14 de febrero, 10 de mayo); Jul–Dic -> AAAA2 (Navidad).
// Ej.: 20262 = Navidad 2026. Cada temporada reinicia los folios en #001.
const TZ = 'America/Mexico_City'

const seasonSql = (tsExpr) =>
    `(EXTRACT(YEAR FROM (${tsExpr}) AT TIME ZONE '${TZ}')::int * 10 + ` +
    `CASE WHEN EXTRACT(MONTH FROM (${tsExpr}) AT TIME ZONE '${TZ}') <= 6 THEN 1 ELSE 2 END)`

const formatFolio = (iFolio) =>
    iFolio == null ? '' : '#' + String(iFolio).padStart(3, '0')

module.exports = { TZ, seasonSql, formatFolio }
