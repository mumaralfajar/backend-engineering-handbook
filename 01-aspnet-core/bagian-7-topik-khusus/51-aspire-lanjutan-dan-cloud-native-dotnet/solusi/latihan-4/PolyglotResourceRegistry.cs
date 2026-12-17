using System;
using System.Collections.Generic;
using System.Linq;

var sims = new List<(string Name, string Runtime, string HealthPath)>
{
    ("pjap-sim", "node", "/health"),
    ("ocr-worker", "python", "/healthz"),
};

if (sims.Count != 2 || !sims.All(s => s.HealthPath.StartsWith("/")))
    throw new Exception("Registry polyglot tidak valid");

Console.WriteLine("LULUS PolyglotResourceRegistry");
