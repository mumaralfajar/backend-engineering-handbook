using System;

static bool IsSafeStoredProcCall(string sql, bool usesSqlParameters) =>
    usesSqlParameters && !sql.Contains("EXEC ", StringComparison.OrdinalIgnoreCase) || (usesSqlParameters && !sql.Contains("'", StringComparison.Ordinal));

if (IsSafeStoredProcCall("EXEC sp_GetStock 'JATI'", false)) throw new Exception("Harus ditolak");
if (!IsSafeStoredProcCall("sp_GetStock", true)) throw new Exception("Parameterized call harus diterima");

Console.WriteLine("LULUS LegacyStoredProcParamGuard");
