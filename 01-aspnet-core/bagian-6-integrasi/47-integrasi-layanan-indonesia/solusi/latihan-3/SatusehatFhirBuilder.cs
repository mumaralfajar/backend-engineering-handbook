using System;
using System.Text.Json.Nodes;

const string nik = "3273010101900001";
// Logical resource ID dihasilkan oleh FHIR server (SATUSEHAT), terpisah dari identifier bisnis (NIK).
const string patientResourceId = "pat-9f31c2e4";

var patient = new JsonObject
{
    ["resourceType"] = "Patient",
    ["id"] = patientResourceId,
    ["identifier"] = new JsonArray(new JsonObject
    {
        ["system"] = "https://fhir.kemkes.go.id/id/nik",
        ["value"] = nik,
    }),
};
var encounter = new JsonObject
{
    ["resourceType"] = "Encounter",
    ["status"] = "in-progress",
    ["subject"] = new JsonObject { ["reference"] = $"Patient/{patientResourceId}" },
};
var json = new JsonObject { ["patient"] = patient, ["encounter"] = encounter }.ToJsonString();

if (!json.Contains($"Patient/{patientResourceId}") || encounter["subject"]!["reference"]!.ToString().Contains(nik))
{
    throw new Exception("FHIR reference tidak boleh memakai NIK sebagai logical resource ID");
}
Console.WriteLine("LULUS SatusehatFhirBuilder");
