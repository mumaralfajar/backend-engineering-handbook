// File: tests/Belajar.PipelineApi.Tests/HoldBodyFilter.cs
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;

namespace Belajar.PipelineApi.Tests;

// Memaksa request tumpang tindih: pembacaan body ditahan sampai semua request
// tiba di titik itu, yaitu setelah middleware correlation ID dan sebelum handler.
public sealed class HoldBodyFilter(int expected) : IStartupFilter
{
    private readonly TaskCompletionSource _allArrived =
        new(TaskCreationOptions.RunContinuationsAsynchronously);
    private int _arrived;

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use((context, nextMiddleware) =>
        {
            context.Request.Body = new HeldStream(context.Request.Body, ArriveAsync);
            return nextMiddleware(context);
        });
        next(app);
    };

    private Task ArriveAsync()
    {
        if (Interlocked.Increment(ref _arrived) == expected)
        {
            _allArrived.SetResult();
        }

        // Batas waktu agar test gagal dengan jelas, bukan menggantung.
        return _allArrived.Task.WaitAsync(TimeSpan.FromSeconds(30));
    }

    private sealed class HeldStream(Stream inner, Func<Task> arrive) : Stream
    {
        private bool _released;

        public override async ValueTask<int> ReadAsync(
            Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            if (!_released)
            {
                _released = true;
                await arrive();
            }

            return await inner.ReadAsync(buffer, cancellationToken);
        }

        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position
        {
            get => throw new NotSupportedException();
            set => throw new NotSupportedException();
        }

        public override void Flush() { }
        public override int Read(byte[] buffer, int offset, int count) =>
            throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) =>
            throw new NotSupportedException();
    }
}
