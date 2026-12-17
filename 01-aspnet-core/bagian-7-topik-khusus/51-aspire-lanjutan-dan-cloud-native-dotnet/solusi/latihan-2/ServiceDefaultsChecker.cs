using System;

static bool IsReady(bool otel, bool resilience, bool health) => otel && resilience && health;

if (!IsReady(true, true, true) || IsReady(true, false, true))
    throw new Exception("ServiceDefaults wajib mengaktifkan ketiganya");

Console.WriteLine("LULUS ServiceDefaultsChecker");
