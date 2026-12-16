using System.Diagnostics;

var store = new Dictionary<string, string>();
static string CheckKey(Dictionary<string, string> db, string key, string hash)
{
    if (!db.TryGetValue(key, out var savedHash))
    {
        db[key] = hash;
        return "PROCESS";
    }
    return savedHash == hash ? "REPLAY" : "CONFLICT";
}

Debug.Assert(CheckKey(store, "k1", "h1") == "PROCESS");
Debug.Assert(CheckKey(store, "k1", "h1") == "REPLAY");
Debug.Assert(CheckKey(store, "k1", "h2") == "CONFLICT");
Console.WriteLine("Latihan 2 OK");
