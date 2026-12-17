using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;

var secret = Encoding.UTF8.GetBytes("test-only-h2h-shared-secret-32b!");

string ComputeHmac(string canonicalPayload) =>
    Convert.ToHexStringLower(HMACSHA256.HashData(secret, Encoding.UTF8.GetBytes(canonicalPayload)));

var seen = new Dictionary<string, string>();
int SubmitBatch(string batchId, string canonicalPayload)
{
    string fp = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(canonicalPayload)));
    if (seen.TryGetValue(batchId, out var existingFp))
    {
        return existingFp == fp ? 200 : 409;
    }
    seen[batchId] = fp;
    return 200;
}

var h1 = ComputeHmac("0:SUP-1:123456:500000.00");
var h2 = ComputeHmac("0:SUP-1:123456:500001.00");
if (h1.Length != 64 || h1 == h2) throw new Exception("HMAC-SHA256 gagal");
if (SubmitBatch("BATCH-1", "0:SUP-1:123456:500000.00") != 200) throw new Exception("Submit awal gagal");
if (SubmitBatch("BATCH-1", "0:SUP-1:123456:500000.00") != 200) throw new Exception("Replay identik harus 200");
if (SubmitBatch("BATCH-1", "0:SUP-1:123456:500001.00") != 409) throw new Exception("Payload berbeda harus 409");

Console.WriteLine("LULUS HostToHostBatchChecksum");
