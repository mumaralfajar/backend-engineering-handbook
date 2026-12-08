// File: src/Belajar.DiApi/Modules/ErpDiExtensions.cs
namespace Belajar.DiApi.Modules;

public sealed class SingletonTrace
{
    public Guid InstanceId { get; } = Guid.NewGuid();
}

public sealed class ScopedTrace
{
    public Guid InstanceId { get; } = Guid.NewGuid();
}

public sealed class TransientTrace
{
    public Guid InstanceId { get; } = Guid.NewGuid();
}

public sealed class TraceInspector(
    SingletonTrace singleton,
    ScopedTrace scoped,
    TransientTrace transient)
{
    public object Read(SingletonTrace directSingleton, ScopedTrace directScoped, TransientTrace directTransient) => new
    {
        SingletonMatches = singleton.InstanceId == directSingleton.InstanceId,
        SingletonId = directSingleton.InstanceId,
        ScopedMatchesWithinRequest = scoped.InstanceId == directScoped.InstanceId,
        ScopedId = directScoped.InstanceId,
        TransientDiffersWithinRequest = transient.InstanceId != directTransient.InstanceId,
        DirectTransientId = directTransient.InstanceId,
        InspectorTransientId = transient.InstanceId
    };
}

public interface INotificationChannel
{
    string ChannelName { get; }
    string FormatMessage(string pesan);
}

public sealed class EmailChannel : INotificationChannel
{
    public string ChannelName => "email";
    public string FormatMessage(string pesan) => $"[EMAIL JRF] {pesan}";
}

public sealed class WhatsAppChannel : INotificationChannel
{
    public string ChannelName => "whatsapp";
    public string FormatMessage(string pesan) => $"[WA JRF] {pesan}";
}

public interface IPricingRule
{
    decimal CalculateNetTotal(decimal grossIdr);
}

public sealed class ConfiguredPricingRule(decimal discountPercent) : IPricingRule
{
    public decimal CalculateNetTotal(decimal grossIdr)
    {
        var factor = 1m - (discountPercent / 100m);
        return Math.Round(grossIdr * factor, 0, MidpointRounding.AwayFromZero);
    }
}

public static class ErpDiServiceCollectionExtensions
{
    public static IServiceCollection AddErpDiDemo(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);

        services.AddSingleton<SingletonTrace>();
        services.AddScoped<ScopedTrace>();
        services.AddTransient<TransientTrace>();
        services.AddScoped<TraceInspector>();

        services.AddKeyedSingleton<INotificationChannel, EmailChannel>("email");
        services.AddKeyedSingleton<INotificationChannel, WhatsAppChannel>("whatsapp");

        // Factory registration membaca konfigurasi dan merakit instance sesuai environment aktif.
        services.AddScoped<IPricingRule>(sp =>
        {
            var configuration = sp.GetRequiredService<IConfiguration>();
            var percent = configuration.GetValue<decimal>("Pricing:DefaultDiscountPercent");
            return new ConfiguredPricingRule(percent);
        });

        return services;
    }
}
