-- Rekap booking per hari lokal dan per staf. Dipanggil lewat TypedSQL.
-- @param {String} $1:tenantId
-- @param {String} $2:timeZone
-- @param {DateTime} $3:from
-- @param {DateTime} $4:until
SELECT
  to_char(b.starts_at AT TIME ZONE $2, 'YYYY-MM-DD') AS day,
  s.id AS staff_id,
  s.display_name AS staff_name,
  count(*) AS total_bookings,
  sum(b.price_idr)::bigint AS revenue_idr
FROM bookings b
JOIN staff s ON s.tenant_id = b.tenant_id AND s.id = b.staff_id
WHERE b.tenant_id = $1::uuid
  AND b.starts_at >= $3
  AND b.starts_at < $4
  AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
GROUP BY 1, s.id, s.display_name
ORDER BY 1, s.display_name, s.id
