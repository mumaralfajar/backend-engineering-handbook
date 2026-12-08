bool filterTransient = false;
bool throwJagaAsal = false;

try
{
    try
    {
        ProsesDalam();
    }
    catch (TimeoutException ex) when (ex.Message.Contains("SEMENTARA"))
    {
        filterTransient = true;
        throw;
    }
}
catch (TimeoutException ex)
{
    throwJagaAsal = ex.StackTrace?.Contains(nameof(ProsesDalam)) == true;
}

Console.WriteLine($"FilterTransient={filterTransient} | ThrowJagaAsal={throwJagaAsal}");

static void ProsesDalam() => throw new TimeoutException("SEMENTARA: jaringan timeout");
