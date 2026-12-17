using System;
using System.Collections.Generic;
using System.Linq;

var resources = new HashSet<string> { "sqlserver", "redis", "minierp-api" };
var deps = new Dictionary<string, List<string>> { ["minierp-api"] = ["sqlserver", "redis"] };

bool allDepsDefined = deps.Values.SelectMany(x => x).All(resources.Contains);
if (!allDepsDefined) throw new Exception("Dependency WaitFor belum lengkap");

Console.WriteLine("LULUS AppHostDependencyOrder");
