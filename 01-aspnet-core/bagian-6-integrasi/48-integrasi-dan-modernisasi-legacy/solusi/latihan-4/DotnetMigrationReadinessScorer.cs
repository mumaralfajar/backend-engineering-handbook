using System;
using System.Collections.Generic;

static string Assess(List<string> deps)
{
    if (deps.Contains("System.Web")) return "NEEDS_YARP_STRANGLER";
    if (deps.Contains("System.ServiceModel")) return "USE_COREWCF_OR_GRPC";
    return "READY_FOR_NET10";
}

if (Assess(["System.Web", "System.ServiceModel"]) != "NEEDS_YARP_STRANGLER") throw new Exception("Harus NEEDS_YARP_STRANGLER");
if (Assess(["System.ServiceModel"]) != "USE_COREWCF_OR_GRPC") throw new Exception("Harus USE_COREWCF_OR_GRPC");
if (Assess(["Dapper"]) != "READY_FOR_NET10") throw new Exception("Harus READY_FOR_NET10");

Console.WriteLine("LULUS DotnetMigrationReadinessScorer");
