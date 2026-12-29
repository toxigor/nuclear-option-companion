using System;
using System.Collections.Generic;
using System.Reflection;
using Newtonsoft.Json;
using Player = NuclearOption.Networking.Player;
using UnityEngine;

namespace NuclearOptionCompanion
{
    internal static class Instruments
    {
        internal static double? Measure(float value)
        {
            if (float.IsNaN(value) || float.IsInfinity(value)) return null;
            return Math.Round(value, 3);
        }

        // A missing optional API must not interrupt the primary instruments.
        private static readonly Dictionary<string, float> retry = new Dictionary<string, float>();
        internal static object Optional(string part, Func<object> read, Action<string> warn)
        {
            float due;
            if (retry.TryGetValue(part, out due) && Time.unscaledTime < due) return null;
            try { return read(); }
            catch (Exception error)
            {
                retry[part] = Time.unscaledTime + 15f;
                warn(part + " unavailable: " + error.Message);
                return null;
            }
        }

        private static object Pilot()
        {
            Player player;
            if (!GameManager.GetLocalPlayer<Player>(out player) || player == null) return null;
            return new { rank = player.PlayerRank, fundsM = Measure(player.Allocation) };
        }

        internal static string Sample(out string state, Action<string> warn, ChartFeed chart, HealthMonitor health, EjectionMonitor ejection, StartupMonitor startup, DamageMonitor damage)
        {
            var pilot = Optional("Pilot", Pilot, warn);
            Aircraft aircraft;
            if (!GameManager.GetLocalAircraft(out aircraft) || aircraft == null) aircraft = null;
            var alert = Optional("Ejection", () => ejection.Sample(aircraft, Time.realtimeSinceStartup), warn);
            bool eject = alert is bool && (bool)alert;
            if (aircraft == null)
            {
                state = "waiting";
                return JsonConvert.SerializeObject(new { v = 7, state, pilot, eject });
            }

            state = "live";
            var pose = aircraft.transform;
            var nose = pose.forward;
            var body = aircraft.cockpit == null ? null : aircraft.cockpit.rb;
            var model = aircraft.definition;
            var gearState = aircraft.gearState;
            var standby = Optional("Startup", () => startup.Standby(aircraft, Time.realtimeSinceStartup), warn);
            var heading = Mathf.Repeat(Mathf.Atan2(nose.x, nose.z) * Mathf.Rad2Deg, 360f);
            return JsonConvert.SerializeObject(new
            {
                v = 7, state, pilot, eject,
                startup = standby == null ? null : new { cycle = startup.Cycle, standby },
                damage = Optional("Structure", () => damage.Sample(aircraft, Time.unscaledTime), warn),
                tankFires = Optional("Tank fires", () => HealthMonitor.TankFires(aircraft), warn),
                engines = Optional("Engines", () => health.Engines(aircraft, warn), warn),
                ignition = Optional("Ignition", () => aircraft.Ignition, warn),
                stall = Optional("Stall", () => health.Stall.Sample(aircraft, eject, Time.unscaledTime), warn),
                airBrake = Optional("Air brake", () => health.AirBrake(aircraft), warn),
                nav = Optional("Chart", () => chart.Position(aircraft, warn), warn),
                code = model == null ? null : model.code,
                name = model == null ? null : model.unitName,
                headingDeg = Measure(heading),
                pitchDeg = Measure(Mathf.Asin(Mathf.Clamp(nose.y, -1f, 1f)) * Mathf.Rad2Deg),
                rollDeg = Measure(Mathf.Atan2(-pose.right.y, pose.up.y) * Mathf.Rad2Deg),
                speedMps = Measure(aircraft.speed),
                altitudeM = Measure(pose.position.GlobalY()),
                radarM = aircraft.radarAlt < 0 ? null : Measure(aircraft.radarAlt),
                climbMps = body == null ? null : Measure(body.linearVelocity.y),
                loadG = Measure(aircraft.gForce),
                throttle = Measure(aircraft.GetInputs().throttle),
                fuel = Measure(aircraft.GetFuelLevel()),
                // The KR-67 can report valid gear states without a child LandingGear component.
                hasGear = gearState == LandingGear.GearState.Uninitialized ? (bool?)null : true,
                hasRadar = Optional("Radar fit", () => aircraft.radar != null, warn),
                radarEmitting = Optional("Radar", () => RadarEmission(aircraft), warn),
                gear = gearState == LandingGear.GearState.LockedExtended,
                gearMotion = gearState == LandingGear.GearState.Extending ? "extending" :
                    gearState == LandingGear.GearState.Retracting ? "retracting" : null,
                wing = Optional("Wing angle", () => health.Wing(aircraft), warn),
                axis = Optional("Auxiliary axis", () => health.Axis(aircraft), warn),
                rotor = Optional("Rotor", () => HealthMonitor.Rotor(aircraft), warn),
                threats = Optional("Missile warning", () => Threats(aircraft), warn),
                weaponsLocked = Optional("Weapon safety", () => WeaponSafety(aircraft), warn),
                stores = Optional("Stores", () => ReadStores(aircraft, warn), warn),
                countermeasures = Optional("Countermeasures", () => Countermeasures(aircraft), warn),
                systems = Optional("Electrical", () => Electrical(aircraft), warn)
            });
        }

        // A fitted radar in standby is different from a missing detector.
        private static bool? RadarEmission(Aircraft aircraft)
        {
            if (aircraft.radar == null || !(aircraft.radar is Radar)) return null;
            return aircraft.HasRadarEmission();
        }

        // Unit definitions commonly use the generic code MSL for unrelated weapons.
        internal static string MissileName(Missile missile)
        {
            try
            {
                var info = missile.GetWeaponInfo();
                if (info != null)
                {
                    if (Specific(info.weaponName)) return info.weaponName.Trim();
                    if (Specific(info.shortName)) return info.shortName.Trim();
                }
            }
            catch (Exception) { /* Keep the marker even if the weapon info is unavailable. */ }
            var model = missile.definition;
            if (model == null) return null;
            if (Specific(model.code)) return model.code.Trim();
            return Specific(model.unitName) ? model.unitName.Trim() : null;
        }

        private static bool Specific(string label)
        {
            return !string.IsNullOrWhiteSpace(label) &&
                !string.Equals(label.Trim(), "MSL", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(label.Trim(), "Missile", StringComparison.OrdinalIgnoreCase);
        }

        // Only report what the local aircraft's own warning system knows.
        private static List<object> Threats(Aircraft aircraft)
        {
            var warning = aircraft.GetMissileWarningSystem();
            if (warning == null || warning.knownMissiles == null) return null;
            var types = new List<object>();
            if (!warning.IsWarning()) return types;
            foreach (var missile in warning.knownMissiles)
            {
                if (missile == null || missile.disabled) continue;
                string seeker;
                try { seeker = missile.GetSeekerType(); }
                catch (Exception) { seeker = null; }
                string label = null;
                object position = null;
                try
                {
                    label = MissileName(missile);
                    GlobalPosition p;
                    var hq = aircraft.NetworkHQ;
                    if (hq != null && hq.TryGetKnownPosition(missile, out p)
                        && Instruments.Measure(p.x).HasValue && Instruments.Measure(p.z).HasValue)
                        position = new { x = Math.Round(p.x), z = Math.Round(p.z) };
                }
                catch (Exception) { /* The warning remains valid without map data. */ }
                types.Add(new { id = missile.GetInstanceID(),
                    seeker = string.IsNullOrWhiteSpace(seeker) ? "UNKNOWN" : seeker, label, position });
            }
            return types;
        }

        private static int? Capacity(int count, int full)
        {
            return full > 0 && count >= 0 && full >= count ? (int?)full : null;
        }

        private static object Electrical(Aircraft aircraft)
        {
            var power = aircraft.GetPowerSupply();
            var cm = aircraft.countermeasureManager;
            RadarJammer jammer;
            bool? ecm = cm == null ? (bool?)null : cm.TryGetRadarJammer(out jammer) && jammer != null;
            return new {
                charge = power == null ? null : Measure(power.GetCharge()),
                energyKJ = power == null ? null : Measure(power.GetChargeKJ()),
                hasJammer = ecm,
                jamming = ecm == true ? (bool?)(aircraft.GetECMIntensity() > 0.001f) : null
            };
        }

        // The public API exposes only the selected station and a first-station ratio.
        // Read the game's existing counts. CountAmmo() would also update the HUD.
        private static class StationFields
        {
            private const BindingFlags Flags = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
            internal static readonly FieldInfo Stations = typeof(CountermeasureManager).GetField("countermeasureStations", Flags);
            internal static readonly FieldInfo Devices = typeof(CountermeasureManager)
                .GetNestedType("CountermeasureStation", BindingFlags.NonPublic | BindingFlags.Public)
                .GetField("countermeasures", Flags);
        }

        private static List<object> Countermeasures(Aircraft aircraft)
        {
            var cm = aircraft.countermeasureManager;
            if (cm == null) return null;
            var result = new List<object>();
            if (cm.StationCount == 0) return result;
            if (StationFields.Stations == null || StationFields.Devices == null) throw new MissingFieldException("countermeasureStations");
            var stations = StationFields.Stations.GetValue(cm) as System.Collections.IList;
            if (stations == null) return null;
            for (int index = 0; index < stations.Count; index++)
            {
                var station = stations[index];
                if (station == null) continue;
                var devices = StationFields.Devices.GetValue(station) as List<Countermeasure>;
                if (devices == null || devices.Count == 0) continue;
                Countermeasure first = null;
                int count = 0, full = 0;
                bool counted = true, knownCapacity = true;
                foreach (var device in devices)
                {
                    if (device == null) continue;
                    if (first == null) first = device;
                    if (device.chargeable || device is RadarJammer || device.ammo < 0) counted = false;
                    count += device.ammo;
                    var flare = device as FlareEjector;
                    var chaff = device as ChaffEjector;
                    if (flare != null) full += flare.GetMaxAmmo();
                    else if (chaff != null) full += chaff.GetMaxAmmo();
                    else knownCapacity = false;
                }
                if (first == null) continue;
                result.Add(new {
                    label = first.displayName,
                    jammer = first is RadarJammer,
                    count = counted ? (int?)count : null,
                    capacity = counted && knownCapacity ? Capacity(count, full) : null,
                    selected = cm.activeIndex == index
                });
            }
            return result;
        }

        // Match WeaponStatus.UpdateSafety for the selected station, even during gear travel.
        private static bool? WeaponSafety(Aircraft aircraft)
        {
            var manager = aircraft.weaponManager;
            var station = manager == null ? null : manager.currentWeaponStation;
            if (station == null) return null;
            return station.SafetyIsOn(aircraft);
        }

        private static List<object> ReadStores(Aircraft aircraft, Action<string> warn)
        {
            if (aircraft.weaponStations == null) return null;
            var active = aircraft.weaponManager == null ? null : aircraft.weaponManager.currentWeaponStation;
            var result = new List<object>();
            foreach (var station in aircraft.weaponStations)
            {
                if (station == null || station.WeaponInfo == null) continue;
                var info = station.WeaponInfo;
                result.Add(new
                {
                    label = string.IsNullOrWhiteSpace(info.weaponName) ? info.shortName : info.weaponName,
                    count = station.Ammo,
                    capacity = Capacity(station.Ammo, station.FullAmmo),
                    selected = ReferenceEquals(station, active),
                    locked = Optional("Station safety " + result.Count, () => station.SafetyIsOn(aircraft), warn)
                });
            }
            return result;
        }
    }
}
