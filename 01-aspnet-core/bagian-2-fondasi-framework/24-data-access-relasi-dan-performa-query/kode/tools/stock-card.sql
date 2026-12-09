-- File: tools/stock-card.sql
-- Query kartu stok persis seperti yang dikirim EF Core (sp_executesql dengan parameter),
-- beserta execution plan aktual (STATISTICS PROFILE) dan jumlah halaman yang dibaca (STATISTICS IO).
SET NOCOUNT ON;

DECLARE @item uniqueidentifier = (SELECT Id FROM Items WHERE Code = N'VOL-0042');
DECLARE @warehouse uniqueidentifier = (SELECT Id FROM Warehouses WHERE Code = N'JPR-BB');
IF @item IS NULL THROW 50000, 'Jalankan tools/seed-volume.sql lebih dulu.', 1;

SET STATISTICS IO ON;
SET STATISTICS PROFILE ON;

EXEC sys.sp_executesql
    N'SELECT TOP(@p) [s].[OccurredAtUtc], [s].[MovementType], [s].[Quantity], [s].[SourceDocument]
FROM [StockMovements] AS [s]
WHERE [s].[ItemId] = @itemId AND [s].[WarehouseId] = @warehouseId AND [s].[OccurredAtUtc] >= @fromUtc AND [s].[OccurredAtUtc] < @toUtcExclusive
ORDER BY [s].[OccurredAtUtc] DESC, [s].[Id] DESC',
    N'@p int, @itemId uniqueidentifier, @warehouseId uniqueidentifier, @fromUtc datetimeoffset, @toUtcExclusive datetimeoffset',
    @p = 100,
    @itemId = @item,
    @warehouseId = @warehouse,
    @fromUtc = '2026-10-31T17:00:00+00:00',
    @toUtcExclusive = '2026-11-30T17:00:00+00:00';
