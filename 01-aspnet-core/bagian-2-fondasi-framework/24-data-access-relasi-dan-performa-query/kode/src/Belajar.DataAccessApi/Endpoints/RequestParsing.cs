// File: src/Belajar.DataAccessApi/Endpoints/RequestParsing.cs
using System.Globalization;

namespace Belajar.DataAccessApi.Endpoints;

// Query string diterima sebagai string lalu diperiksa di sini, agar setiap nilai salah dijawab 400
// dengan nama field-nya, bukan diam-diam diganti default.
public static class RequestParsing
{
    private static readonly DateOnly MinDate = new(2000, 1, 1);
    private static readonly DateOnly MaxDate = new(2100, 12, 31);

    public static DateOnly? Date(Dictionary<string, string[]> errors, string field, string? value)
    {
        if (value is null)
        {
            return null;
        }

        if (DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            && date >= MinDate && date <= MaxDate)
        {
            return date;
        }

        errors[field] = ["Pakai format yyyy-MM-dd antara 2000-01-01 dan 2100-12-31."];
        return null;
    }

    public static int Integer(
        Dictionary<string, string[]> errors, string field, string? value, int fallback, int max)
    {
        if (value is null)
        {
            return fallback;
        }

        if (int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var number)
            && number >= 1 && number <= max)
        {
            return number;
        }

        errors[field] = [$"Harus bilangan bulat 1 sampai {max}."];
        return fallback;
    }

    // Hanya satu nama enum utuh. Angka dan gabungan seperti "Draft,Issued" ditolak.
    public static TEnum? Name<TEnum>(string? value)
        where TEnum : struct, Enum =>
        Enum.GetValues<TEnum>()
            .Cast<TEnum?>()
            .FirstOrDefault(v => string.Equals(v.ToString(), value, StringComparison.OrdinalIgnoreCase));

    public static string Code(string value) => value.Trim().ToUpperInvariant();
}
