-- File: tools/seed-volume.sql
-- Data volume untuk latihan execution plan: 200 item dan 200.000 mutasi stok. Aman dijalankan ulang.
-- Jalankan SESUDAH data awal (gudang JPR-BB dan SBY-DIST) ada di database.
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF (SELECT COUNT(*) FROM Warehouses WHERE Code IN (N'JPR-BB', N'SBY-DIST')) < 2
    THROW 50000, 'Data awal belum ada. Jalankan dotnet dotnet-ef database update lebih dulu.', 1;

BEGIN TRANSACTION;

WITH numbers AS (
    SELECT TOP (200) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects
)
INSERT INTO Items (Id, Code, Name, ItemType, BaseUomCode, SafetyStock, StandardCostIdr, LeadTimeDays, CreatedAtUtc)
SELECT NEWID(), v.Code, CONCAT(N'Item volume ', numbers.n), N'RawMaterial', N'PCS', 0, 1000, 1,
       '2026-01-01T00:00:00+00:00'
FROM numbers
CROSS APPLY (SELECT CONCAT(N'VOL-', RIGHT(CONCAT(N'000', numbers.n), 4)) AS Code) AS v
WHERE NOT EXISTS (SELECT 1 FROM Items WHERE Items.Code = v.Code);

IF NOT EXISTS (SELECT 1 FROM StockMovements WHERE SourceDocument LIKE N'VOL-%')
BEGIN
    WITH numbers AS (
        SELECT TOP (200000) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n
        FROM sys.all_columns AS a CROSS JOIN sys.all_columns AS b
    )
    INSERT INTO StockMovements (ItemId, WarehouseId, MovementType, Quantity, SourceDocument, OccurredAtUtc)
    SELECT i.Id,
           w.Id,
           CASE WHEN numbers.n % 3 = 0 THEN N'Issue' ELSE N'Receipt' END,
           CASE WHEN numbers.n % 3 = 0 THEN -1 ELSE 2 END,
           CONCAT(N'VOL-', numbers.n),
           DATEADD(SECOND, numbers.n * 150, CAST('2026-01-01T00:00:00+00:00' AS datetimeoffset))
    FROM numbers
    JOIN Items AS i ON i.Code = CONCAT(N'VOL-', RIGHT(CONCAT(N'000', numbers.n % 200 + 1), 4))
    JOIN Warehouses AS w ON w.Code = CASE WHEN (numbers.n / 200) % 2 = 0 THEN N'JPR-BB' ELSE N'SBY-DIST' END
    ORDER BY numbers.n;
END;

COMMIT TRANSACTION;

UPDATE STATISTICS StockMovements WITH FULLSCAN;

SELECT COUNT(*) AS VolumeMovements FROM StockMovements WHERE SourceDocument LIKE N'VOL-%';
