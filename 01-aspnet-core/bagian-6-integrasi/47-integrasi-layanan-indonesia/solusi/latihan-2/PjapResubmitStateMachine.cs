using System;
using System.Collections.Generic;

var states = new Dictionary<string, string>();
string Submit(string subId, bool nitkuValid)
{
    if (states.ContainsKey(subId)) return "DUPLICATE";
    var status = nitkuValid ? "Approved" : "Rejected";
    states[subId] = status;
    return status;
}

if (Submit("SUB-1", false) != "Rejected") throw new Exception("Harus Rejected");
if (Submit("SUB-1", true) != "DUPLICATE") throw new Exception("SubmissionId lama harus ditolak");
if (Submit("SUB-2", true) != "Approved") throw new Exception("SubmissionId baru harus Approved");

Console.WriteLine("LULUS PjapResubmitStateMachine");
