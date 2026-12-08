try
{
    ValidasiOrder(-1);
}
catch (OrderDitolakException ex)
{
    Console.WriteLine($"Kode={ex.Kode} | Inner={ex.InnerException?.GetType().Name}");
}

static void ValidasiOrder(int qty)
{
    try
    {
        if (qty <= 0) throw new ArgumentOutOfRangeException(nameof(qty), "Qty harus positif.");
    }
    catch (ArgumentOutOfRangeException ex)
    {
        throw new OrderDitolakException("ORDER_DITOLAK", "Order tidak memenuhi syarat.", ex);
    }
}

sealed class OrderDitolakException(string kode, string pesan, Exception inner)
    : Exception(pesan, inner)
{
    public string Kode { get; } = kode;
}
