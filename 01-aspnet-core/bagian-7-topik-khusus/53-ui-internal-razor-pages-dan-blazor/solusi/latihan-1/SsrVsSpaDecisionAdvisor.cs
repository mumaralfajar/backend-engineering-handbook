using System;

static string Recommend(string scenario) => scenario switch
{
    "internal-pr-approval" or "master-data-crud" => "BLAZOR_SSR",
    _ => "SPA",
};

if (Recommend("internal-pr-approval") != "BLAZOR_SSR" || Recommend("realtime-gantt-editor") != "SPA")
    throw new Exception("Rekomendasi UI salah");

Console.WriteLine("LULUS SsrVsSpaDecisionAdvisor");
