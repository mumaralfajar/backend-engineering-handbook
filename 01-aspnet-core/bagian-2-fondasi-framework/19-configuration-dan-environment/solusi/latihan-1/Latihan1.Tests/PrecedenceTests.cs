using Latihan1.Api;
using Xunit;

namespace Latihan1.Tests;

public sealed class PrecedenceTests
{
    [Fact]
    public void BuildMerged_GivesHighestPriorityToCliThenEnvOverride()
    {
        var baseSettings = new Dictionary<string, string?>
        {
            ["ErpPricing:Currency"] = "IDR",
            ["ErpPricing:DefaultMarginPercent"] = "25",
            ["ErpIntegration:TimeoutSeconds"] = "10"
        };
        var envOverrides = new Dictionary<string, string?>
        {
            ["ErpPricing:DefaultMarginPercent"] = "30",
            ["ErpIntegration:TimeoutSeconds"] = "20"
        };
        var cliArgs = new[] { "--ErpPricing:DefaultMarginPercent=35" };

        var config = PrecedenceLoader.BuildMerged(baseSettings, envOverrides, cliArgs);

        Assert.Equal("IDR", config["ErpPricing:Currency"]);
        Assert.Equal("20", config["ErpIntegration:TimeoutSeconds"]);
        Assert.Equal("35", config["ErpPricing:DefaultMarginPercent"]);
    }
}
