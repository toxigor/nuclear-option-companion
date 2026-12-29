using System;
using System.Collections.Generic;

namespace NuclearOptionCompanion
{
    // Main thread only. A fragment can disappear from partLookup between two samples.
    internal sealed class DamageMonitor
    {
        private Aircraft owner;
        private string model;
        private readonly Dictionary<UnitPart, string> bound = new Dictionary<UnitPart, string>();
        private readonly HashSet<string> detached = new HashSet<string>();
        private readonly HashSet<string> seen = new HashSet<string>();
        internal sealed class Snapshot
        {
            public string model;
            public Dictionary<string, int?> zones;
        }
        private Snapshot last;
        private float nextRead;

        internal void Clear()
        {
            if (bound.Count != 0)
            {
                foreach (var part in bound.Keys)
                    if (part != null) part.OnDetach -= OnDetach;
                bound.Clear();
            }
            detached.Clear();
            seen.Clear();
            last = null;
            owner = null;
            model = null;
            nextRead = 0;
        }

        private void OnDetach(UnitPart part)
        {
            string name;
            if (bound.TryGetValue(part, out name)) detached.Add(name);
            nextRead = 0;
        }

        internal Snapshot Sample(Aircraft aircraft, float now)
        {
            if (!ReferenceEquals(owner, aircraft)) Clear();
            if (owner == null)
            {
                var def = aircraft.definition;
                if (def == null || def.unitPrefab == null) return null;
                model = def.unitPrefab.name;
                owner = aircraft;
            }
            if (now < nextRead && last != null) return last;
            var parts = aircraft.GetAllParts();
            if (parts == null) return null;
            var current = new Dictionary<string, int?>();
            seen.Clear();
            foreach (var part in parts)
            {
                if (part == null || !(part is AeroPart) || part.parentUnit != aircraft) continue;
                string key;
                if (!bound.TryGetValue(part, out key))
                {
                    key = part.gameObject.name;
                    if (string.IsNullOrEmpty(key)) continue;
                    bound.Add(part, key);
                    part.OnDetach += OnDetach;
                }
                if (!seen.Add(key)) { current[key] = null; continue; }
                if (part.IsDetached()) detached.Add(key);
                else detached.Remove(key);
                float hp = part.hitPoints;
                current[key] = float.IsNaN(hp) || float.IsInfinity(hp) ? (int?)null :
                    (int)Math.Floor(Math.Max(0f, Math.Min(100f, hp)));
            }
            // Repair restores HP without necessarily generating another damage event.
            // Disappearance alone is not evidence of separation.
            foreach (var name in bound.Values)
                if (!seen.Contains(name)) current[name] = null;
            foreach (var name in detached) current[name] = -1;
            if (current.Count == 0) return null;
            nextRead = now + .1f;
            return last = new Snapshot { model = model, zones = current };
        }
    }
}
