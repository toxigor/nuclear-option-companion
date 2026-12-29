using System;
using System.Collections.Generic;
using System.Reflection;
using UnityEngine;

namespace NuclearOptionCompanion
{
    // Read the actual engine instruments, including failures that predate the browser connection.
    internal sealed class HealthMonitor
    {
        private const BindingFlags Fields = BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Instance;
        private static readonly FieldInfo TankBurning = typeof(FuelTank).GetField("onFire", Fields);
        private static readonly FieldInfo TankPart = typeof(FuelTank).GetField("part", Fields);
        private static readonly FieldInfo GaugeSource = typeof(EngineTelemetry).GetField("engineInterface", Fields);
        private static readonly FieldInfo GaugeState = typeof(EngineTelemetry).GetField("engineState", Fields);
        private static readonly FieldInfo BrakePart = typeof(Airbrake).GetField("part", Fields);
        private static readonly FieldInfo BrakeActive = typeof(Airbrake).GetField("active", Fields);
        private static readonly FieldInfo Nozzles = typeof(Turbojet).GetField("nozzles", Fields);
        private static readonly FieldInfo DuctTarget = typeof(DuctedThrustSystem).GetField("angleTarget", Fields);
        private static readonly FieldInfo DuctLimit = typeof(DuctedThrustSystem).GetField("swivelLimit", Fields);
        private static readonly FieldInfo FanPart = typeof(Turbofan).GetField("part", Fields);
        private static readonly FieldInfo ReverseEfficiency = typeof(Turbofan).GetField("reverseThrustEfficiency", Fields);
        private static readonly FieldInfo ReverseAmount = typeof(Turbofan).GetField("reverseThrustAmount", Fields);
        private readonly List<Airbrake> brakes = new List<Airbrake>();
        private Aircraft brakeOwner;
        private float nextBrakeScan;
        private Aircraft current;

        private Aircraft wingOwner;
        private SwingWingController sweep;
        private TiltWingController tilt;
        private Aircraft axisOwner;
        private SwivelDuctSystem swivel;
        private DuctedThrustSystem duct;
        private static readonly string[] Corners = { "FL", "FR", "RL", "RR" };

        internal object Wing(Aircraft aircraft)
        {
            if (wingOwner != aircraft)
            {
                sweep = aircraft.GetComponentInChildren<SwingWingController>(true);
                tilt = aircraft.GetComponentInChildren<TiltWingController>(true);
                wingOwner = aircraft;
            }
            if (sweep != null) return WingReading("SWEEP", aircraft, sweep.GetWingAngle(),
                sweep.GetLowerAngleLimit(), sweep.GetUpperAngleLimit());
            if (tilt != null) return WingReading("TILT", aircraft, tilt.GetWingAngle(),
                tilt.GetLowerAngleLimit(), tilt.GetUpperAngleLimit());
            return null;
        }

        private static object WingReading(string kind, Aircraft aircraft, float angle, float lower, float upper)
        {
            float input = aircraft.GetInputs().customAxis1;
            return new { kind, deg = Instruments.Measure(angle), min = Instruments.Measure(lower),
                max = Instruments.Measure(upper), targetDeg = Instruments.Measure(input).HasValue
                    ? Instruments.Measure(Mathf.Lerp(lower, upper, input)) : null };
        }

        // Each attached, reverse-capable fan has its own actuator on the C-75.
        private static double? ReverseTravel(Aircraft aircraft)
        {
            if (aircraft.engines == null || FanPart == null || ReverseEfficiency == null || ReverseAmount == null)
                return null;
            int count = 0;
            float sum = 0;
            foreach (var engine in aircraft.engines)
            {
                var fan = engine as Turbofan;
                if (fan == null || (float)ReverseEfficiency.GetValue(fan) <= 0f) continue;
                var part = FanPart.GetValue(fan) as UnitPart;
                if (part == null || part.parentUnit != aircraft || part.IsDetached()) continue;
                float amount = (float)ReverseAmount.GetValue(fan);
                if (!Instruments.Measure(amount).HasValue) return null;
                sum += Mathf.Clamp01(amount);
                count++;
            }
            return count == 0 ? null : Instruments.Measure(sum / count);
        }

        private static string Model(Aircraft aircraft)
        {
            var def = aircraft.definition;
            return def == null || def.unitPrefab == null ? null : def.unitPrefab.name;
        }

        // Read the actual nozzle angle. Other gauges display the command after assist.
        internal object Axis(Aircraft aircraft)
        {
            if (axisOwner != aircraft)
            {
                swivel = aircraft.GetComponentInChildren<SwivelDuctSystem>(true);
                duct = aircraft.GetComponentInChildren<DuctedThrustSystem>(true);
                axisOwner = aircraft;
            }
            if (swivel != null) return new { kind = "NOZZLE", value = Instruments.Measure(swivel.GetNozzleAngle()),
                max = 90, targetDeg = Instruments.Measure((1f - aircraft.GetInputs().customAxis1) * 90f) };
            if (duct != null)
            {
                // Swivel() applies flight limits before moving the nozzle toward angleTarget.
                var limit = DuctLimit == null ? null : Instruments.Measure((float)DuctLimit.GetValue(duct));
                return new { kind = "NOZZLE", value = Instruments.Measure(duct.GetNozzleAngle()),
                    max = limit ?? (Model(aircraft) == "VTOLTrainer1" ? 110 : 120),
                    targetDeg = DuctTarget == null ? null : Instruments.Measure((float)DuctTarget.GetValue(duct)) };
            }
            string kind;
            switch (Model(aircraft))
            {
                case "UtilityHelo1": kind = "PUSHER"; break;
                case "CargoJet1": kind = "REVERSE"; break;
                case "UFO": kind = "REPULSOR"; break;
                default: return null;
            }
            var input = aircraft.GetInputs().customAxis1;
            if (float.IsNaN(input) || float.IsInfinity(input)) return null;
            if (kind == "REVERSE") return new { kind, value = Mathf.Clamp01(input), reverseAmount = ReverseTravel(aircraft) };
            return new { kind, value = Mathf.Clamp01(input) };
        }

        // 0.35.4 PhysicalRPMGauge averages the named shafts, not the turbines.
        internal static object Rotor(Aircraft aircraft)
        {
            var model = Model(aircraft);
            bool coaxial = model == "UtilityHelo1";
            if (!coaxial && model != "AttackHelo1") return null;
            int seen = 0;
            float rpm = 0, vrs = 0;
            if (aircraft.engines == null) return null;
            foreach (var engine in aircraft.engines)
            {
                var shaft = engine as RotorShaft;
                if (shaft == null) continue;
                var part = shaft.GetUnitPart();
                if (part == null || part.parentUnit != aircraft || part.IsDetached()) continue;
                string name = part.gameObject.name;
                int bit = coaxial ? (name == "hub_L" ? 1 : name == "hub_U" ? 2 : 0) : (name == "rotorhub" ? 1 : 0);
                if (bit == 0 || (seen & bit) != 0) continue;
                seen |= bit;
                rpm += shaft.GetRPM();
                vrs += shaft.GetVRSFactor();
            }
            if (coaxial) { rpm *= .5f; vrs *= .5f; }
            bool complete = seen == (coaxial ? 3 : 1);
            double? reading = complete ? Instruments.Measure(rpm) : null;
            bool airborne = aircraft.radarAlt > aircraft.definition.spawnOffset.y + 1f;
            return new {
                rpm = reading,
                low = reading.HasValue ? (bool?)(rpm < (coaxial ? 250f : 260f)) : null,
                vrs = complete && Instruments.Measure(vrs).HasValue ? (bool?)(airborne && vrs > .1f) : null
            };
        }

        private readonly Dictionary<IEngine, EngineTelemetry> gauges = new Dictionary<IEngine, EngineTelemetry>();
        internal readonly StallMonitor Stall = new StallMonitor();
        private readonly Dictionary<Type, HealthFields> fields = new Dictionary<Type, HealthFields>();
        private float nextScan;
        private float nextRead;
        private List<object> readings;

        internal void Clear()
        {
            Stall.Clear();
            current = null;
            brakeOwner = null;
            brakes.Clear();
            wingOwner = null;
            axisOwner = null;
            sweep = null;
            tilt = null;
            swivel = null;
            duct = null;
            gauges.Clear();
            readings = null;
            nextScan = nextRead = 0f;
        }

        internal static object TankFires(Aircraft aircraft)
        {
            var tanks = aircraft.GetFuelTanks();
            if (tanks == null || tanks.Count == 0 || TankBurning == null) return null;
            int count = 0;
            foreach (var tank in tanks)
            {
                if (tank == null || !(bool)TankBurning.GetValue(tank)) continue;
                var part = TankPart == null ? null : TankPart.GetValue(tank) as UnitPart;
                if (part != null && part.IsDetached()) continue;
                count++;
            }
            return count;
        }

        // Not all cockpits have an EngineTelemetry component. Engine RPM and ignition
        // are not evidence of failure: a healthy, stopped engine should not cause an alert.
        private sealed class HealthFields
        {
            internal readonly FieldInfo Operable;
            internal readonly FieldInfo Condition;
            internal HealthFields(Type type)
            {
                Operable = type.GetField("operable", Fields);
                Condition = type.GetField("condition", Fields);
            }
        }

        private string Status(IEngine engine)
        {
            HealthFields health;
            var type = engine.GetType();
            if (!fields.TryGetValue(type, out health))
            {
                health = new HealthFields(type);
                fields.Add(type, health);
            }
            bool? operable = health.Operable == null ? null : health.Operable.GetValue(engine) as bool?;
            if (operable == false) return "inop";

            EngineTelemetry gauge;
            if (gauges.TryGetValue(engine, out gauge) && gauge != null && GaugeState != null)
            {
                switch (GaugeState.GetValue(gauge).ToString())
                {
                    case "Failure": return "inop";
                    case "Damage": return "fault";
                    case "AllClear": return "ok";
                }
            }

            if (!operable.HasValue) return null;
            var condition = health.Condition == null ? null : health.Condition.GetValue(engine) as float?;
            if (condition.HasValue && condition.Value < 1f) return "fault";
            return condition.HasValue || engine is ConstantSpeedProp ? "ok" : null;
        }

        // Airbrake.active follows actual panel extension, including automatic deployment.
        // The wheel brake input is independent. Some unit parts have their own hierarchy.
        internal bool? AirBrake(Aircraft aircraft)
        {
            if (BrakeActive == null || BrakePart == null) return SplitBrake.Read(aircraft);
            if (brakeOwner != aircraft || Time.unscaledTime >= nextBrakeScan)
            {
                aircraft.GetComponentsInChildren<Airbrake>(true, brakes);
                var parts = aircraft.GetAllParts();
                if (parts != null)
                {
                    var found = new List<Airbrake>();
                    foreach (var part in parts)
                    {
                        if (part == null || part.IsDetached() || part.transform.IsChildOf(aircraft.transform)) continue;
                        part.GetComponentsInChildren<Airbrake>(true, found);
                        foreach (var brake in found)
                            if (!brakes.Contains(brake)) brakes.Add(brake);
                    }
                }
                brakeOwner = aircraft;
                nextBrakeScan = Time.unscaledTime + (brakes.Count == 0 ? 5f : 15f);
            }
            bool? deployed = null;
            foreach (var brake in brakes)
            {
                if (brake == null || !brake.isActiveAndEnabled) continue;
                var part = BrakePart.GetValue(brake) as UnitPart;
                if (part == null || part.parentUnit != aircraft || part.IsDetached()) continue;
                if ((bool)BrakeActive.GetValue(brake)) return true;
                deployed = false;
            }
            return deployed ?? SplitBrake.Read(aircraft);
        }

        // JetNozzle sums only the afterburner stages. Turbojet also includes dry thrust.
        private static double? Afterburner(Turbojet jet, string state)
        {
            if (Nozzles == null) return null;
            var nozzles = Nozzles.GetValue(jet) as JetNozzle[];
            if (nozzles == null) return null;
            float max = 0, thrust = 0;
            foreach (var nozzle in nozzles)
            {
                if (nozzle == null) continue;
                max += nozzle.GetMaxThrust();
                thrust += nozzle.GetTotalThrust();
            }
            if (max <= 0) return null;
            return Instruments.Measure(state == "inop" ? 0f : Mathf.Clamp01(thrust / max));
        }

        internal object Engines(Aircraft aircraft, Action<string> warn)
        {
            if (current != aircraft)
            {
                Clear();
                current = aircraft;
            }
            if (Time.unscaledTime < nextRead) return readings;
            var list = aircraft.engineStates;
            if (list == null || list.Count == 0)
            {
                var instruments = aircraft.GetComponentInChildren<Cockpit>(true);
                if (instruments != null) list = instruments.GetEngineStates();
            }
            if (list == null) return null;
            if (Time.unscaledTime >= nextScan && GaugeSource != null)
            {
                gauges.Clear();
                foreach (var gauge in aircraft.GetComponentsInChildren<EngineTelemetry>(true))
                {
                    if (gauge == null) continue;
                    var source = GaugeSource.GetValue(gauge) as IEngine;
                    if (source != null) gauges[source] = gauge;
                }
                nextScan = Time.unscaledTime + (gauges.Count == 0 ? 5f : 15f);
            }
            var result = new List<object>();
            var seen = new HashSet<IEngine>();
            bool quad = Model(aircraft) == "QuadVTOL1";
            foreach (var engine in list)
            {
                if (engine == null || (engine is UnityEngine.Object && (engine as UnityEngine.Object) == null)
                    || !seen.Add(engine)) continue;
                var jet = engine as Turbojet;
                var state = Status(engine);
                string side = null;
                if (list.Count > 1 && engine.transform != null)
                {
                    var x = aircraft.transform.InverseTransformPoint(engine.transform.position).x;
                    if (Math.Abs(x) > .25f) side = x < 0 ? "L" : "R";
                }
                string mount = null;
                if (quad && engine.transform != null)
                {
                    var name = engine.transform.gameObject.name;
                    foreach (var corner in Corners)
                        if (name == "hub_" + corner || name == "engine_" + corner) mount = corner;
                }
                var ratio = engine.GetRPMRatio();
                result.Add(new {
                    kind = engine.GetType().Name,
                    mount,
                    state,
                    afterburner = jet == null ? null : Instruments.Optional("Afterburner", () => Afterburner(jet, state), warn),
                    side,
                    rpm = engine is ConstantSpeedProp && !float.IsInfinity(ratio) && !float.IsNaN(ratio)
                        ? (double?)ratio : Instruments.Measure(ratio),
                    fire = jet == null ? (bool?)null : jet.engineFire
                });
            }
            nextRead = Time.unscaledTime + .1f;
            readings = result;
            return readings;
        }
    }
}
