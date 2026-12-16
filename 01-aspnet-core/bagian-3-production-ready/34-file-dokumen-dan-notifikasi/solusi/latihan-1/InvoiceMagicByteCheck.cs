using System.Text;

bool IsPdf(byte[] b) => b.Length >= 5 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F' && b[4] == '-';

if (!IsPdf(Encoding.UTF8.GetBytes("%PDF-1.4\n"))) throw new Exception("PDF valid harus lulus");
if (IsPdf(Encoding.UTF8.GetBytes("<script>xss</script>"))) throw new Exception("HTML palsu wajib ditolak");

Console.WriteLine("LULUS InvoiceMagicByteCheck");
