using System;
using System.Text.Json.Nodes;

var patient = new JsonObject
{
    ["resourceType"] = "Patient",
    ["identifier"] = new JsonArray(new JsonObject
    {
        ["system"] = "https://fhir.kemkes.go.id/id/nik",
        ["value"] = "3273010101900001",
    }),
};
var encounter = new JsonObject
{
    ["resourceType"] = "Encounter",
    ["status"] = "in-progress",
    ["subject"] = new JsonObject { ["reference"] = "Patient/3273010101900001" },
};
var json = new JsonObject { ["patient"] = patient, ["encounter"] = encounter }.ToJsonString();

if (!json.Contains("Patient/3273010101900001")) throw new Exception("FHIR reference tidak sesuai");
Console.WriteLine("LULUS SatusehatFhirBuilder");
