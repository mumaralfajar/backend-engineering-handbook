using System;

static bool CanTransition(string from, string to) => (from, to) switch
{
    ("Draft", "Submitted") => true,
    ("Submitted", "Level1Approved") or ("Submitted", "Approved") or ("Submitted", "Rejected") => true,
    ("Level1Approved", "Approved") or ("Level1Approved", "Rejected") => true,
    _ => false,
};

if (CanTransition("Draft", "Approved")) throw new Exception("Draft -> Approved harus dilarang");
if (!CanTransition("Submitted", "Level1Approved")) throw new Exception("Transisi valid harus diizinkan");

Console.WriteLine("LULUS DocumentStateMachineGuard");
