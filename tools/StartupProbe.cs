using System;
using NuclearOptionCompanion;

internal sealed partial class Aircraft
{
    internal bool landed = true;
    internal PilotPlayerState pilot = new PilotPlayerState();
    public bool IsLanded() { return landed; }
    public bool TryGetPilotPlayerState(out PilotPlayerState p) { p = pilot; return p != null; }
}

internal static class BootHandler
{
    public static bool IsBooting;
}

internal sealed class PilotPlayerState
{
    private bool hasUsedThrottle;
    public event Action<bool> OnFirstThrottleUse;
    public bool Subscribed { get { return OnFirstThrottleUse != null; } }
    public void Trigger(bool fromToggle)
    {
        if (hasUsedThrottle) return;
        hasUsedThrottle = true;
        if (Subscribed) OnFirstThrottleUse(fromToggle);
    }
}

internal static class StartupProbe
{
    private static void Check(bool ok, string context)
    {
        if (!ok) throw new Exception("Startup test failed: " + context);
    }

    internal static void Run()
    {
        var monitor = new StartupMonitor();
        foreach (bool toggle in new[] { true, false })
        {
            var aircraft = new Aircraft();
            BootHandler.IsBooting = false;
            Check(monitor.Standby(aircraft, 0), "before BootHandler.Start");
            BootHandler.IsBooting = true;
            Check(monitor.Standby(aircraft, 30) && aircraft.pilot.Subscribed, "cold");
            aircraft.pilot.Trigger(toggle);
            Check(!monitor.Standby(aircraft, 31) && !aircraft.pilot.Subscribed, "first use");
            monitor.Clear();
            Check(!monitor.Standby(aircraft, 32), "late join");
        }
        var old = new Aircraft();
        var next = new Aircraft();
        monitor.Standby(old, 33);
        int cycle = monitor.Cycle;
        monitor.Standby(next, 34);
        Check(!old.pilot.Subscribed && cycle != monitor.Cycle, "replace");
        old.pilot.Trigger(true);
        Check(monitor.Standby(next, 35), "stale event");
        monitor.Clear();
        Check(!next.pilot.Subscribed, "cleanup");
        BootHandler.IsBooting = false;
        monitor.Standby(next, 36);
        Check(!monitor.Standby(next, 36.3f), "no handler");
        Check(!monitor.Standby(new Aircraft { landed = false }, 37), "air start");
        Console.WriteLine("Startup monitor checks passed");
    }
}
