-- Partial index: hanya angsuran PENDING yang masuk (sekitar 2% dari tabel), urut sesuai ORDER BY.
DROP INDEX CONCURRENTLY IF EXISTS idx_loan_installments_pending_due;
CREATE INDEX CONCURRENTLY idx_loan_installments_pending_due
    ON loan_installments (due_date, id)
    WHERE status = 'PENDING';
