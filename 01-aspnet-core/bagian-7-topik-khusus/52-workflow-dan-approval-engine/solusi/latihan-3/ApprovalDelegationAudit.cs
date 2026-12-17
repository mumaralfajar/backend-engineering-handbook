using System;

static string RecordDelegatedApprove(string requester, string actor, string onBehalfOf)
{
    if (requester == actor) throw new InvalidOperationException("Self-approval dilarang");
    return $"APPROVE:Actor={actor}:OnBehalfOf={onBehalfOf}";
}

var log = RecordDelegatedApprove("ppic-1", "deputi-1", "mgr-1");
if (!log.Contains("OnBehalfOf=mgr-1")) throw new Exception("Audit delegasi wajib tercatat");

Console.WriteLine("LULUS ApprovalDelegationAudit");
