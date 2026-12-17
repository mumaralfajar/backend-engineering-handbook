using System;

static string MapTarget(string mode) => mode switch
{
    "azd" => "azure-container-apps",
    "k8s" => "kubernetes-manifest",
    _ => "local-apphost",
};

if (MapTarget("azd") != "azure-container-apps" || MapTarget("k8s") != "kubernetes-manifest")
    throw new Exception("Target deploy Aspire salah");

Console.WriteLine("LULUS AspireDeployTargetMapper");
