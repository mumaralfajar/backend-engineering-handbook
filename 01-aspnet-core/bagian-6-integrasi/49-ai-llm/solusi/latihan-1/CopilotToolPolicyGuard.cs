using System;
using System.Collections.Generic;

var auditLog = new List<string>();
bool AuthorizeTool(string role, string toolName)
{
    if (role == "Sales" && toolName == "GetLastPurchasePrice")
    {
        auditLog.Add($"DENY:{role}:{toolName}");
        return false;
    }
    return true;
}

if (AuthorizeTool("Sales", "GetLastPurchasePrice") || auditLog.Count != 1)
    throw new Exception("Sales tidak boleh akses harga beli");
if (!AuthorizeTool("Purchasing", "GetLastPurchasePrice"))
    throw new Exception("Purchasing harus diizinkan");

Console.WriteLine("LULUS CopilotToolPolicyGuard");
