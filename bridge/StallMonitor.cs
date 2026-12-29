using System;
using System.Reflection;
using UnityEngine;

namespace NuclearOptionCompanion
{
    // Sample the active HUD's state. Start/end events are global, can be missed
    // while disconnected, and don't identify the aircraft that raised them.
    internal sealed class StallMonitor
    {
        private sealed class Display
        {
            internal readonly Type Type;
            internal readonly FieldInfo Owner, Stalling;

            internal Display(string name)
            {
                Type = typeof(Aircraft).Assembly.GetType(name);
                if (Type == null) return;
                const BindingFlags fields = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
                Owner = Type.GetField("aircraft", fields);
                Stalling = Type.GetField("isStalling", fields);
            }

            internal bool Matches(Behaviour hud, Aircraft aircraft)
            {
                return hud != null && hud.isActiveAndEnabled && ReferenceEquals(Owner.GetValue(hud), aircraft);
            }

            internal Behaviour Find(Aircraft aircraft)
            {
                if (Owner == null || Stalling == null || Stalling.FieldType != typeof(bool)) return null;
                foreach (var candidate in UnityEngine.Object.FindObjectsByType(Type, FindObjectsSortMode.None))
                {
                    var hud = candidate as Behaviour;
                    if (Matches(hud, aircraft)) return hud;
                }
                return null;
            }
        }

        private static readonly Display[] Sources = {
            new Display("NuclearOption.PhysicalHUD.PhysicalAoADisplay"), new Display("AoADisplay")
        };
        private Aircraft owner;
        private Behaviour instrument;
        private Display source;
        private float nextSearch;

        internal void Clear()
        {
            owner = null;
            instrument = null;
            source = null;
            nextSearch = 0;
        }

        internal bool? Sample(Aircraft aircraft, bool eject, float now)
        {
            if (aircraft == null || eject || aircraft.disabled || aircraft.HasEjected())
            {
                Clear();
                return null;
            }
            if (!ReferenceEquals(owner, aircraft))
            {
                Clear();
                owner = aircraft;
            }
            if (source != null && !source.Matches(instrument, aircraft))
            {
                instrument = null;
                source = null;
                nextSearch = 0;
            }
            // Only search on bind or loss of the instrument. Helicopters may have no AoA display.
            if (source == null && now >= nextSearch)
            {
                nextSearch = now + 1f;
                foreach (var display in Sources)
                {
                    instrument = display.Find(aircraft);
                    if (instrument == null) continue;
                    source = display;
                    break;
                }
            }
            return source == null ? null : source.Stalling.GetValue(instrument) as bool?;
        }
    }
}
