var processed = new HashSet<string>();
int journalCount = 0;

void HandleGrPosted(string eventId)
{
    if (processed.Add(eventId)) journalCount++;
}

HandleGrPosted("ev-gr-10");
HandleGrPosted("ev-gr-10");
if (journalCount != 1) throw new Exception($"Jurnal harus 1, aktual={journalCount}");

Console.WriteLine("LULUS IdempotentJournalConsumer");
