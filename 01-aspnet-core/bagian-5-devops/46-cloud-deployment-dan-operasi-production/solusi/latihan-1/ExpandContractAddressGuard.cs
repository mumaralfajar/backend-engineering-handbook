using System.Diagnostics;
using System.Text.RegularExpressions;

Debug.Assert(IsSafeExpand("ALTER TABLE customers ADD street NVARCHAR(200) NULL;"));
Debug.Assert(!IsSafeExpand("ALTER TABLE customers DROP COLUMN address;"));
Console.WriteLine("LULUS: ExpandContractAddressGuard");

static bool IsSafeExpand(string sql)
    => !Regex.IsMatch(sql, @"\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b", RegexOptions.IgnoreCase);
