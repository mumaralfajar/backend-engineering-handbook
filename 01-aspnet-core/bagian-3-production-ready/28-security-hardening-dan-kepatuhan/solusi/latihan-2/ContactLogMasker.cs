string MaskPhone(string phone) => $"{phone[..4]}****{phone[^4..]}";
string MaskEmail(string email)
{
    int at = email.IndexOf('@');
    return $"{email[..2]}***{email[at..]}";
}

if (MaskPhone("081234567890") != "0812****7890") throw new Exception("Masking HP tidak sesuai");
if (MaskEmail("hendra@jati.co.id") != "he***@jati.co.id") throw new Exception("Masking email tidak sesuai");

Console.WriteLine("LULUS ContactLogMasker");
