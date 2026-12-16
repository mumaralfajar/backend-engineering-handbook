using System.Diagnostics;

Debug.Assert(IsIsolatedQuery("sales", "SELECT * FROM sales.sales_orders WHERE id = @id"));
Debug.Assert(!IsIsolatedQuery("sales", "SELECT * FROM sales.sales_orders o JOIN inventory.stock_balances s ON o.sku = s.sku"));
Console.WriteLine("LULUS: SchemaIsolationRule");

static bool IsIsolatedQuery(string ownerSchema, string sql)
{
    string[] knownSchemas = ["purchasing", "inventory", "production", "sales"];
    foreach (string schema in knownSchemas)
    {
        if (schema != ownerSchema && sql.Contains($"{schema}.", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }
    }
    return true;
}
