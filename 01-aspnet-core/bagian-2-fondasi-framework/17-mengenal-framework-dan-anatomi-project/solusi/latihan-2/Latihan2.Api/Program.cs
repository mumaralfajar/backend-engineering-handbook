// File: solusi/latihan-2/Latihan2.Api/Program.cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error");
}
else
{
    app.Use(async (context, next) =>
    {
        var awal = TimeProvider.System.GetTimestamp();
        context.Response.OnStarting(() =>
        {
            var durasi = TimeProvider.System.GetElapsedTime(awal);
            context.Response.Headers["X-Debug-Elapsed-Ms"] = durasi.TotalMilliseconds.ToString("F2");
            return Task.CompletedTask;
        });
        await next();
    });
}

app.MapGet("/ping", () => Results.Ok(new { Ok = true }));
app.MapGet("/boom", () => { throw new InvalidOperationException("Detail sensitif internal"); });
app.Map("/error", () => Results.Problem(
    title: "Terjadi kesalahan layanan",
    statusCode: StatusCodes.Status500InternalServerError));

app.Run();

public partial class Program;
