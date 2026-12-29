using System.Collections.Generic;
using System.Reflection;

namespace NuclearOptionCompanion
{
    // Aircraft registers its split surfaces for LocalSimFixedUpdate, including detached hierarchies.
    internal static class SplitBrake
    {
        private const BindingFlags Fields = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
        private static readonly FieldInfo Surfaces = typeof(Aircraft).GetField("controlSurfaces", Fields);
        private static readonly FieldInfo Attached = typeof(ControlSurface).GetField("attachedSurface", Fields);
        private static readonly FieldInfo Limit = typeof(ControlSurface).GetField("maxSplit", Fields);
        private static readonly FieldInfo Amount = typeof(ControlSurface).GetField("splitAmount", Fields);

        internal static bool? Read(Aircraft aircraft)
        {
            if (Surfaces == null || Attached == null || Limit == null || Amount == null) return null;
            var surfaces = Surfaces.GetValue(aircraft) as List<ControlSurface>;
            if (surfaces == null || surfaces.Count == 0) return null;
            var throttle = aircraft.GetInputs().throttle;
            if (float.IsNaN(throttle) || float.IsInfinity(throttle)) return null;

            bool? deployed = null;
            foreach (var surface in surfaces)
            {
                if (surface == null || !((float)Limit.GetValue(surface) > 0f)) continue;
                var part = Attached.GetValue(surface) as UnitPart;
                if (part == null || part.parentUnit != aircraft || part.IsDetached()) continue;
                float angle = (float)Amount.GetValue(surface);
                if (float.IsNaN(angle) || float.IsInfinity(angle)) continue;
                // ControlSurfaceJob_Math also opens one side for yaw. Only zero throttle
                // commands braking, and full rudder can leave the opposite side closed.
                if (throttle == 0f && angle > 0f) return true;
                deployed = false;
            }
            return deployed;
        }
    }
}
