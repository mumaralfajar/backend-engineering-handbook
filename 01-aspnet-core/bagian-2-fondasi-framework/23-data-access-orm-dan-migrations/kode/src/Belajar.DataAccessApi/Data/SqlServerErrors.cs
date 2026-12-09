// File: src/Belajar.DataAccessApi/Data/SqlServerErrors.cs
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Data;

public static class SqlServerErrors
{
    // 2601 = duplicate key row in unique index, 2627 = violation of UNIQUE/PRIMARY KEY constraint.
    public static bool IsUniqueViolation(DbUpdateException exception) =>
        exception.InnerException is SqlException sqlEx && sqlEx.Number is 2601 or 2627;
}
