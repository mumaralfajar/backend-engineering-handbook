var usedTokens = new HashSet<string>();
var revokedFamilies = new HashSet<string>();

bool TryUseRefresh(string familyId, string tokenId)
{
    if (revokedFamilies.Contains(familyId)) return false;
    if (!usedTokens.Add(tokenId))
    {
        revokedFamilies.Add(familyId);
        return false;
    }
    return true;
}

if (!TryUseRefresh("fam-1", "rt-1")) throw new Exception("Pemakaian pertama harus berhasil");
if (TryUseRefresh("fam-1", "rt-1")) throw new Exception("Reuse harus ditolak");
if (TryUseRefresh("fam-1", "rt-2")) throw new Exception("Seluruh keluarga token wajib dicabut setelah reuse");

Console.WriteLine("LULUS RefreshFamilyGuard");
