using System;
using System.Collections.Generic;
using NuclearOptionCompanion;

internal sealed partial class Aircraft
{
    internal readonly List<ControlSurface> controlSurfaces = new List<ControlSurface>();
    private readonly ControlInputs inputs = new ControlInputs();
    public ControlInputs GetInputs() { return inputs; }
}

internal sealed class ControlInputs { public float throttle; }
internal sealed class ControlSurface
{
    internal UnitPart attachedSurface;
    internal float maxSplit, splitAmount;
}

internal static class SplitBrakeProbe
{
    private static void Check(Aircraft aircraft, bool? expected, string stage)
    {
        if (SplitBrake.Read(aircraft) != expected) throw new Exception("Split brake check failed at " + stage);
    }

    internal static void Run()
    {
        var a = new Aircraft();
        Check(a, null, "no surfaces");
        var left = new ControlSurface { attachedSurface = new UnitPart { parentUnit = a } };
        var right = new ControlSurface { attachedSurface = new UnitPart { parentUnit = a } };
        a.controlSurfaces.Add(left);
        a.controlSurfaces.Add(right);
        Check(a, null, "ordinary control surfaces");

        // Multirole1, Darkreach, FastBomber1, CAS1. Simulate the job at full pedal travel.
        foreach (var pair in new[] { new[] {25f, 1f}, new[] {30f, .7f}, new[] {60f, .5f}, new[] {45f, 0f} })
        {
            left.maxSplit = right.maxSplit = pair[0];
            a.GetInputs().throttle = 0;
            left.splitAmount = right.splitAmount = 0;
            Check(a, false, "servo has not opened");
            left.splitAmount = right.splitAmount = pair[0];
            Check(a, true, "both open");
            left.splitAmount = pair[0] * (1 - pair[1]);
            Check(a, true, "brake with yaw");
            a.GetInputs().throttle = .5f;
            left.splitAmount = 0;
            right.splitAmount = pair[0] * pair[1];
            Check(a, false, "yaw alone");
        }
        a.GetInputs().throttle = 0;
        left.splitAmount = 45;
        left.attachedSurface.Break();
        Check(a, false, "detached open side");
        right.splitAmount = float.NaN;
        Check(a, null, "unavailable angle");
        right.splitAmount = 45;
        right.attachedSurface.parentUnit = new Aircraft();
        Check(a, null, "foreign part");
        Console.WriteLine("Split brake checks passed");
    }
}
