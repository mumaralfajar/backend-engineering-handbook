using System;
using System.Collections.Generic;
using System.Security.Claims;

var auditLog = new List<string>();
var allowlist = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal)
{
    ["GetLastPurchasePrice"] = new(StringComparer.OrdinalIgnoreCase) { "Purchasing", "Finance" },
    ["GetStock"] = new(StringComparer.OrdinalIgnoreCase) { "Sales", "Purchasing", "Finance" },
};

bool AuthorizeTool(ClaimsPrincipal principal, string toolName)
{
    string role = principal.FindFirst("role")?.Value ?? "Guest";
    if (!allowlist.TryGetValue(toolName, out var allowedRoles) || !allowedRoles.Contains(role))
    {
        auditLog.Add($"DENY:{role}:{toolName}");
        return false;
    }
    return true;
}

var salesUser = new ClaimsPrincipal(new ClaimsIdentity([new Claim("role", "Sales")], "Bearer"));
var purchasingUser = new ClaimsPrincipal(new ClaimsIdentity([new Claim("role", "Purchasing")], "Bearer"));

if (AuthorizeTool(salesUser, "GetLastPurchasePrice") || auditLog.Count != 1)
    throw new Exception("Sales tidak boleh akses harga beli");
if (!AuthorizeTool(purchasingUser, "GetLastPurchasePrice"))
    throw new Exception("Purchasing harus diizinkan");

Console.WriteLine("LULUS CopilotToolPolicyGuard");
