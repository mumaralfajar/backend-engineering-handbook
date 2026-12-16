using System.Diagnostics;

var m1 = new Money(150_000m, "IDR");
var m2 = new Money(50_000m, "IDR");
Debug.Assert(m1.Add(m2).Amount == 200_000m);
Debug.Assert(m1.Subtract(m2).Amount == 100_000m);

bool mismatch = false;
try
{
    m1.Add(new Money(10m, "USD"));
}
catch (InvalidOperationException)
{
    mismatch = true;
}
Debug.Assert(mismatch);
Console.WriteLine("LULUS: QuantityMoneyVo");

readonly record struct Money
{
    public decimal Amount { get; }
    public string Currency { get; }

    public Money(decimal amount, string currency)
    {
        if (amount < 0m) throw new ArgumentException("Negatif");
        Amount = amount;
        Currency = currency;
    }

    public Money Add(Money other)
        => Currency == other.Currency ? new Money(Amount + other.Amount, Currency) : throw new InvalidOperationException("Mata uang berbeda");

    public Money Subtract(Money other)
        => Currency == other.Currency && Amount >= other.Amount ? new Money(Amount - other.Amount, Currency) : throw new InvalidOperationException("Operasi invalid");
}
