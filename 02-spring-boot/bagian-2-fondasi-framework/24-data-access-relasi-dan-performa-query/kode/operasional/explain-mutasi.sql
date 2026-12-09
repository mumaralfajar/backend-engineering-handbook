-- Query halaman pertama endpoint mutasi, untuk satu rekening muatan.
EXPLAIN (ANALYZE, BUFFERS)
SELECT posted_at, direction, amount, description, reference_number
FROM account_entries
WHERE account_id = md5('load-account-1')::uuid
  AND posted_at >= TIMESTAMPTZ '2025-01-01T00:00:00Z'
  AND posted_at < TIMESTAMPTZ '2027-01-01T00:00:00Z'
ORDER BY posted_at DESC, id DESC
FETCH FIRST 20 ROWS ONLY;
