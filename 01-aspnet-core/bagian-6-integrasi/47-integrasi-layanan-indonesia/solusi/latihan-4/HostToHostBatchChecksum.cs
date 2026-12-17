using System;
using System.Security.Cryptography;
using System.Text;

static string ComputeSha256(string payload) =>
    Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(payload)));

var c1 = ComputeSha256("SUP-1:123456:500000.00");
var c2 = ComputeSha256("SUP-1:123456:500001.00");
if (c1.Length != 64 || c1 == c2) throw new Exception("Checksum SHA-256 gagal");

Console.WriteLine("LULUS HostToHostBatchChecksum");
