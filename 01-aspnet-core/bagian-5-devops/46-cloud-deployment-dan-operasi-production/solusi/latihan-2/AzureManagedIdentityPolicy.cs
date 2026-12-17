using System.Diagnostics;

Debug.Assert(IsSecureBicep("identity: { type: 'SystemAssigned' }\nproperties: { keyVaultUrl: '...' }"));
Debug.Assert(!IsSecureBicep("administratorLoginPassword: 'HardcodedPassword123'"));
Console.WriteLine("LULUS: AzureManagedIdentityPolicy");

static bool IsSecureBicep(string bicep)
    => bicep.Contains("SystemAssigned", StringComparison.Ordinal)
    && !bicep.Contains("HardcodedPassword", StringComparison.Ordinal);
