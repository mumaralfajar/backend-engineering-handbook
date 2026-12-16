var seen = new HashSet<string>();
int updates = 0;

void OnWebhook(string eventId)
{
    if (seen.Add(eventId)) updates++;
}

OnWebhook("wh-99");
OnWebhook("wh-99");
if (updates != 1) throw new Exception("Webhook duplikat hanya boleh diproses 1x");

Console.WriteLine("LULUS WebhookDeduplicator");
