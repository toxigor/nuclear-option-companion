namespace NuclearOptionCompanion
{
    // Only Unity's main thread samples the local aircraft and receives its event.
    internal sealed class EjectionMonitor
    {
        private Aircraft bound;
        private bool pending;
        private float until;

        // Never call back into the game or the network from an aircraft event.
        private void OnEject() { pending = true; }

        internal bool Sample(Aircraft current, float now)
        {
            if (!ReferenceEquals(bound, current))
            {
                Detach();
                if (current != null)
                {
                    // A replacement aircraft always starts with a clean annunciator.
                    pending = false;
                    until = 0;
                    current.onEject += OnEject;
                    bound = current;
                }
            }
            // The event and removal of the aircraft can occur between samples.
            if (pending)
            {
                pending = false;
                until = now + 4.5f;
            }
            return now < until;
        }

        private void Detach()
        {
            // Destroyed Unity objects can compare equal to null but still hold delegates.
            if (!ReferenceEquals(bound, null)) bound.onEject -= OnEject;
            bound = null;
        }

        internal void Clear()
        {
            Detach();
            pending = false;
            until = 0;
        }
    }
}
