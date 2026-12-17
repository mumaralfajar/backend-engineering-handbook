using System;
using System.Collections.Generic;

var audit = new List<string>();
void ExecuteBulkArchive(int affectedRows)
{
    // ExecuteUpdateAsync melewati SaveChangesInterceptor -> catat audit manual
    audit.Add($"BULK_ARCHIVE:rows={affectedRows}");
}

ExecuteBulkArchive(250);
if (audit.Count != 1 || audit[0] != "BULK_ARCHIVE:rows=250")
    throw new Exception("Audit bulk update wajib dicatat");

Console.WriteLine("LULUS BulkUpdateBypassWarning");
