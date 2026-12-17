using System;
using System.Collections.Generic;

var audit = new List<string>();
bool isDeleted = false;

void InterceptDelete(string entityId)
{
    isDeleted = true;
    audit.Add($"SOFT_DELETE:{entityId}");
}

InterceptDelete("ITEM-1");
if (!isDeleted || audit.Count != 1) throw new Exception("Interceptor gagal");

Console.WriteLine("LULUS SoftDeleteAuditInterceptor");
