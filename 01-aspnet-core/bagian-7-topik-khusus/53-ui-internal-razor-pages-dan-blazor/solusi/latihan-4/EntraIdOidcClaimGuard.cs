using System;

static bool IsAuthorizedApprover(string? oid, string? role) =>
    !string.IsNullOrWhiteSpace(oid) && role == "Approver";

if (IsAuthorizedApprover(null, "Approver") || !IsAuthorizedApprover("oid-1", "Approver"))
    throw new Exception("OIDC claim guard gagal");

Console.WriteLine("LULUS EntraIdOidcClaimGuard");
