using System.Diagnostics;

string frame = FormatSse("wo-status", "{\"wo\":\"WO-001\",\"status\":\"COMPLETED\"}");
Debug.Assert(frame.StartsWith("event: wo-status\n", StringComparison.Ordinal));
Debug.Assert(frame.EndsWith("\n\n", StringComparison.Ordinal));
Console.WriteLine("LULUS: SseEventFormatter");

static string FormatSse(string eventName, string jsonData)
    => $"event: {eventName}\ndata: {jsonData}\n\n";
