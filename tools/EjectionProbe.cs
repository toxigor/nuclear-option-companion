using System;
using NuclearOptionCompanion;

// Isolated stand-in for the one aircraft event used by EjectionMonitor.
internal sealed partial class Aircraft
{
    public event Action onEject;
    public void Eject() { if (onEject != null) onEject(); }
    public bool Subscribed { get { return onEject != null; } }
}

internal static class EjectionProbe
{
    private static void Check(bool ok, string context)
    {
        if (!ok) throw new Exception("Ejection test failed: " + context);
    }

    internal static void Run()
    {
        var monitor = new EjectionMonitor();
        var first = new Aircraft();
        var next = new Aircraft();
        Check(!monitor.Sample(first, 1) && first.Subscribed, "initial bind");
        Check(!monitor.Sample(null, 2) && !first.Subscribed, "ordinary exit");
        first.Eject();
        Check(!monitor.Sample(null, 3), "former aircraft");
        monitor.Sample(first, 4);
        first.Eject();
        Check(monitor.Sample(null, 5) && !first.Subscribed, "event and exit in one tick");
        Check(monitor.Sample(null, 9) && !monitor.Sample(null, 9.5f), "expiry while waiting");
        monitor.Sample(first, 10);
        first.Eject();
        Check(monitor.Sample(first, 11), "live");
        Check(!monitor.Sample(next, 12) && !first.Subscribed, "new aircraft");
        next.Eject();
        monitor.Clear();
        Check(!next.Subscribed && !monitor.Sample(null, 13), "disconnect");
        Console.WriteLine("Ejection monitor checks passed");
    }
}
