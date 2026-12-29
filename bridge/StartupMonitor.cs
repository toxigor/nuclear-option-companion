using System.Reflection;

namespace NuclearOptionCompanion
{
    // Sampled on Unity's main thread. Never issue ignition or throttle commands.
    internal sealed class StartupMonitor
    {
        private static readonly FieldInfo Used = typeof(PilotPlayerState).GetField("hasUsedThrottle",
            BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public);
        private Aircraft bound;
        private PilotPlayerState pilot;
        private bool triggered;
        private bool finished;
        private float joined;
        internal int Cycle { get; private set; }

        // Both Toggle Engine (true) and first positive throttle (false) start the HUD.
        private void OnFirstUse(bool fromToggle) { triggered = true; }

        internal bool Standby(Aircraft aircraft, float now)
        {
            if (!ReferenceEquals(aircraft, bound))
            {
                Clear();
                bound = aircraft;
                Cycle++;
                joined = now;
            }
            if (finished) return false;
            if (triggered || Used == null || !aircraft.IsLanded()) return Finish();

            // The aircraft can become visible before BootHandler.Start runs.
            bool initializing = now - joined < .2f;
            PilotPlayerState current;
            if (!aircraft.TryGetPilotPlayerState(out current) || current == null)
            {
                if (initializing) return true;
                return Finish();
            }
            if (!ReferenceEquals(pilot, current))
            {
                Detach();
                // A tab opened after the one-shot event must not wait for it again.
                if ((bool)Used.GetValue(current)) return Finish();
                current.OnFirstThrottleUse += OnFirstUse;
                pilot = current;
            }
            if (BootHandler.IsBooting || initializing) return true;
            return Finish();
        }

        private bool Finish()
        {
            Detach();
            finished = true;
            return false;
        }

        private void Detach()
        {
            if (!ReferenceEquals(pilot, null)) pilot.OnFirstThrottleUse -= OnFirstUse;
            pilot = null;
        }

        internal void Clear()
        {
            Detach();
            bound = null;
            triggered = finished = false;
        }
    }
}
