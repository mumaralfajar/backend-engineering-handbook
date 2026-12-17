using System.Diagnostics;

Debug.Assert(IsVerified("ghcr.io/karyalogam/minierp@sha256:9f86d", true, true));
Debug.Assert(!IsVerified("ghcr.io/karyalogam/minierp:latest", true, true));
Console.WriteLine("LULUS: CosignSbomReleaseCheck");

static bool IsVerified(string imageRef, bool hasSbom, bool cosignSigned)
    => imageRef.Contains("@sha256:", StringComparison.Ordinal) && hasSbom && cosignSigned;
