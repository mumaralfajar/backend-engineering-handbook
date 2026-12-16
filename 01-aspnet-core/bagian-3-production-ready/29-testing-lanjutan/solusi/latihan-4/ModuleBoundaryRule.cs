using System.Reflection;

var hasForbidden = typeof(SampleSalesHandler)
    .GetFields(BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Instance)
    .Any(f => f.FieldType.Name.EndsWith("DbContext", StringComparison.Ordinal));

if (hasForbidden) throw new Exception("Handler Sales tidak boleh memegang DbContext modul lain langsung");
Console.WriteLine("LULUS ModuleBoundaryRule");

sealed class SampleSalesService;
sealed class SampleSalesHandler
{
    public SampleSalesService Service { get; } = new();
}
