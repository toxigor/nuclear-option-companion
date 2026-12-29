using System;
using System.Collections.Generic;
using NuclearOptionCompanion;

// No Unity references. Each probe aircraft owns a distinct part list.
internal sealed partial class Aircraft
{
    public readonly FakeDefinition definition = new FakeDefinition();
    public readonly List<UnitPart> parts = new List<UnitPart>();
    public List<UnitPart> GetAllParts() { return parts; }
}
internal sealed class FakeDefinition
{
    public FakeObject unitPrefab = new FakeObject { name = "COIN" };
}
internal sealed class FakeObject { public string name; }
internal class UnitPart
{
    public Aircraft parentUnit;
    public FakeObject gameObject = new FakeObject { name = "wing2_L" };
    public float hitPoints = 100;
    public event Action<UnitPart> OnDetach;
    public bool Subscribed { get { return OnDetach != null; } }
    private bool detached;
    public bool IsDetached() { return detached; }
    public void Break()
    {
        detached = true;
        if (Subscribed) OnDetach(this);
    }
}
internal sealed class AeroPart : UnitPart {}

internal static class DamageProbe
{
    private static void Check(bool result, string stage)
    {
        if (!result) throw new Exception("Damage check: " + stage);
    }
    internal static void Run()
    {
        var monitor = new DamageMonitor();
        var a = new Aircraft();
        var b = new Aircraft();
        var wing = new AeroPart { parentUnit = a, hitPoints = 65.8f };
        a.parts.Add(wing);
        a.parts.Add(new AeroPart { parentUnit = b });
        a.parts.Add(new UnitPart { parentUnit = a });
        var first = monitor.Sample(a, 0);
        Check(first.zones.Count == 1 && first.zones["wing2_L"] == 65, "partial damage on join");
        wing.hitPoints = 100;
        Check(monitor.Sample(a, 1).zones["wing2_L"] == 100, "repair");
        wing.hitPoints = -2;
        Check(monitor.Sample(a, 2).zones["wing2_L"] == 0, "zero HP still attached");
        wing.Break();
        a.parts.Remove(wing);
        Check(monitor.Sample(a, 2.01f).zones["wing2_L"] == -1, "detach and disappear before next tick");
        Check(first.zones["wing2_L"] == 65, "previous snapshot unchanged");
        var other = new AeroPart { parentUnit = b };
        b.parts.Add(other);
        Check(monitor.Sample(b, 3).zones["wing2_L"] == 100 && !wing.Subscribed, "same model, new aircraft");
        b.parts.Clear();
        Check(monitor.Sample(b, 4).zones["wing2_L"] == null, "missing without detach");
        b.parts.Add(other);
        other.hitPoints = float.NaN;
        Check(monitor.Sample(b, 5).zones["wing2_L"] == null, "invalid value");
        monitor.Clear();
        Check(!other.Subscribed, "unsubscribe");
        other.Break();
        Check(monitor.Sample(b, 6).zones["wing2_L"] == -1, "already detached on join");
        monitor.Clear();
        Console.WriteLine("Damage monitor checks passed");
    }
}
