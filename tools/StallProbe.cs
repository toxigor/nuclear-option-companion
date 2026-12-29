using System;
using System.Collections.Generic;
using NuclearOptionCompanion;

// Minimal stand-ins for the assembly, HUD ownership and Unity active-state checks.
namespace UnityEngine
{
    internal enum FindObjectsSortMode { None }
    internal class Object
    {
        internal static readonly List<Behaviour> Scene = new List<Behaviour>();
        public static IEnumerable<Behaviour> FindObjectsByType(Type type, FindObjectsSortMode mode)
        {
            foreach (var hud in Scene) if (type.IsInstanceOfType(hud)) yield return hud;
        }
    }
    internal class Behaviour : Object
    {
        public bool isActiveAndEnabled = true;
    }
}

internal sealed partial class Aircraft
{
    internal bool disabled, ejected;
    public bool HasEjected() { return ejected; }
}

internal sealed class AoADisplay : UnityEngine.Behaviour
{
    internal Aircraft aircraft;
    internal bool isStalling;
}

namespace NuclearOption.PhysicalHUD
{
    internal class PhysicalHUDApp : UnityEngine.Behaviour
    {
        protected Aircraft aircraft;
        public PhysicalHUDApp(Aircraft owner) { aircraft = owner; }
    }
    internal sealed class PhysicalAoADisplay : PhysicalHUDApp
    {
        internal bool isStalling;
        public PhysicalAoADisplay(Aircraft owner) : base(owner) {}
    }
}

internal static class StallProbe
{
    private static void Check(bool ok, string context)
    {
        if (!ok) throw new Exception("Stall test failed: " + context);
    }

    internal static void Run()
    {
        var a = new Aircraft();
        var b = new Aircraft();
        var legacy = new AoADisplay { aircraft = a, isStalling = true };
        var physical = new NuclearOption.PhysicalHUD.PhysicalAoADisplay(b);
        var scene = UnityEngine.Object.Scene;
        scene.Add(legacy);
        scene.Add(physical);
        var monitor = new StallMonitor();
        Check(monitor.Sample(a, false, 0) == true, "connect during stall");
        Check(monitor.Sample(a, false, 60) == true, "long stall");
        legacy.isStalling = false;
        Check(monitor.Sample(a, false, 61) == false, "no end event");
        legacy.isStalling = true;
        Check(monitor.Sample(a, false, 62) == true, "second stall");
        a.disabled = true;
        Check(monitor.Sample(a, false, 63) == null, "disabled aircraft with stale HUD");
        a.disabled = false;
        Check(monitor.Sample(a, true, 64) == null, "ejection alert");
        a.ejected = true;
        Check(monitor.Sample(a, false, 69) == null, "alert expired, pilot gone");
        Check(monitor.Sample(b, false, 70) == false, "other aircraft and inherited HUD owner");
        physical.isStalling = true;
        Check(monitor.Sample(b, false, 71) == true, "physical HUD");
        physical.isActiveAndEnabled = false;
        Check(monitor.Sample(b, false, 72) == null, "inactive HUD");
        legacy.aircraft = b;
        legacy.isStalling = false;
        Check(monitor.Sample(b, false, 73) == false, "HUD switch");
        legacy.isStalling = true;
        Check(monitor.Sample(b, false, 74) == true, "before exit");
        Check(monitor.Sample(null, false, 75) == null, "pilot exit");
        scene.Clear();
        Check(monitor.Sample(b, false, 76) == null, "old HUD forgotten");
        monitor.Clear();
        Console.WriteLine("Stall monitor checks passed");
    }
}
