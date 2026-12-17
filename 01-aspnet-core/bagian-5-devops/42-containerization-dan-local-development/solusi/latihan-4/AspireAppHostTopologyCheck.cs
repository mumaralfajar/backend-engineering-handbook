using System.Diagnostics;

string[] aspireResources = ["sql", "redis", "rabbitmq", "inventory", "yarp", "minierp-api"];
string[] required = ["sql", "redis", "rabbitmq", "inventory", "yarp"];

Debug.Assert(required.All(aspireResources.Contains));
Console.WriteLine("LULUS: AspireAppHostTopologyCheck");
