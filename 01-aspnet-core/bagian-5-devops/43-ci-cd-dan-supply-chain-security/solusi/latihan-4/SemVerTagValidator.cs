using System.Diagnostics;
using System.Text.RegularExpressions;

Debug.Assert(IsSemVerTag("v1.5.2"));
Debug.Assert(!IsSemVerTag("release-1.5"));
Console.WriteLine("LULUS: SemVerTagValidator");

static bool IsSemVerTag(string tag) => Regex.IsMatch(tag, @"^v\d+\.\d+\.\d+$");
