using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json;
using NuclearOption.SavedMission;
using UnityEngine;
using UnityEngine.Experimental.Rendering;

namespace NuclearOptionCompanion
{
    // Unity objects are accessed only from Plugin.Update. The server gets plain byte arrays.
    internal sealed class ChartFeed
    {
        private readonly PanelServer server;
        private Aircraft aircraft;
        private MapSettings map;
        private string key;
        private float nextOverlay;
        private int overlaySequence;
        private readonly List<Missile> launches = new List<Missile>();
        private readonly HashSet<PersistentID> scanned = new HashSet<PersistentID>();
        private float nextCapture;
        private Task<byte[]> encoding;
        private bool ready;
        private float nextObjectives;
        private object objectives;
        private string Root { get { return "/chart/" + key + "/"; } }

        internal ChartFeed(PanelServer server) { this.server = server; }

        internal void Clear()
        {
            if (key == null) return;
            key = null;
            aircraft = null;
            launches.Clear();
            scanned.Clear();
            map = null;
            encoding = null;
            ready = false;
            nextObjectives = 0;
            objectives = null;
            server.ClearChart();
        }

        internal object Position(Aircraft own, Action<string> warn)
        {
            var level = LevelInfo.i;
            var current = level == null ? null : level.LoadedMapSettings;
            if (current == null || !(current.MapSize.x > 0 && current.MapSize.y > 0))
            {
                Clear();
                return null;
            }
            float now = Time.unscaledTime;
            if (key == null || current != map || own != aircraft)
            {
                Clear();
                map = current;
                aircraft = own;
                key = Guid.NewGuid().ToString("N");
                nextCapture = now + 0.3f;
                nextOverlay = now;
            }

            var position = own.GlobalPosition();
            if (!Finite(position.x) || !Finite(position.z)) return null;
            if (!ready && now >= nextCapture)
            {
                try { PrepareImage(); }
                catch (Exception e)
                {
                    encoding = null;
                    nextCapture = now + 30f;
                    warn("Chart image unavailable: " + e.GetBaseException().Message);
                }
            }
            // Discover launches on the slow map tick. Sample only those missiles on each flight tick.
            bool refresh = now >= nextOverlay;
            var outgoing = Instruments.Optional("Own missiles", () => Outgoing(refresh), warn);
            if (refresh)
            {
                nextOverlay = now + .30f;
                if (now >= nextObjectives)
                {
                    nextObjectives = now + 2f;
                    objectives = Instruments.Optional("Objectives", Objectives, warn);
                }
                var overlay = new {
                    sequence = ++overlaySequence,
                    key, name = map.MapDetails != null ? map.MapDetails.MapName : map.name,
                    width = map.MapSize.x, height = map.MapSize.y, offsetX = map.OffsetX, offsetY = map.OffsetY,
                    image = ready,
                    bases = Instruments.Optional("Airbases", Bases, warn),
                    route = Instruments.Optional("Route", Route, warn),
                    objectives,
                    outgoing,
                    contacts = Instruments.Optional("Contacts", Contacts, warn)
                };
                server.SetChartFile(Root + "overlay.json", Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(overlay)));
            }
            return new { key, x = Math.Round(position.x, 1), z = Math.Round(position.z, 1), outgoing };
        }

        private static bool Finite(float n) { return !float.IsNaN(n) && !float.IsInfinity(n); }

        private void PrepareImage()
        {
            if (encoding != null)
            {
                if (!encoding.IsCompleted) return;
                byte[] png = encoding.Result;
                if (png == null || png.Length == 0) throw new InvalidOperationException("Empty chart image");
                server.SetChartFile(Root + "map.png", png);
                encoding = null;
                ready = true;
                return;
            }
            if (map.MapImage == null) { nextCapture = Time.unscaledTime + 2; return; }
            // Downsample on the GPU. Only the thread-safe PNG encoder sees the copied RGBA array.
            var copy = CopySprite(map.MapImage, 3072);
            try
            {
                var bytes = copy.GetRawTextureData();
                uint width = (uint)copy.width, height = (uint)copy.height;
                encoding = Task.Run(() => ImageConversion.EncodeArrayToPNG(bytes, GraphicsFormat.R8G8B8A8_UNorm, width, height, 0));
            }
            finally { UnityEngine.Object.Destroy(copy); }
        }

        private static Texture2D CopySprite(Sprite sprite, int maxSize)
        {
            var source = sprite.texture;
            var rect = sprite.textureRect;
            var scale = Mathf.Min(1f, maxSize / Mathf.Max(rect.width, rect.height));
            int w = Mathf.Max(1, Mathf.RoundToInt(rect.width * scale));
            int h = Mathf.Max(1, Mathf.RoundToInt(rect.height * scale));
            var old = RenderTexture.active;
            var surface = RenderTexture.GetTemporary(w, h, 0, RenderTextureFormat.ARGB32);
            Texture2D copy = null;
            try
            {
                Graphics.Blit(source, surface,
                    new Vector2(rect.width / source.width, rect.height / source.height),
                    new Vector2(rect.x / source.width, rect.y / source.height));
                RenderTexture.active = surface;
                copy = new Texture2D(w, h, TextureFormat.RGBA32, false);
                copy.ReadPixels(new Rect(0, 0, w, h), 0, 0, false);
                return copy;
            }
            catch
            {
                if (copy != null) UnityEngine.Object.Destroy(copy);
                throw;
            }
            finally
            {
                RenderTexture.active = old;
                RenderTexture.ReleaseTemporary(surface);
            }
        }

        private object Objectives()
        {
            var hq = aircraft.NetworkHQ;
            if (hq == null || MissionManager.Runner == null) return null;
            var places = new List<MissionPosition.PositionResult>();
            MissionPosition.GetAllPositionsResults(hq, default(GlobalPosition), false, places);
            var result = new List<object>();
            var numbers = new Dictionary<object, int>();
            foreach (var item in places)
            {
                var p = item.Position;
                if (!Finite(p.x) || !Finite(p.z) || item.Objective == null) continue;
                int number;
                if (!numbers.TryGetValue(item.Objective, out number))
                    numbers[item.Objective] = number = numbers.Count + 1;
                var data = item.Objective.SavedObjective;
                string title = string.IsNullOrWhiteSpace(data.DisplayName) ? data.ObjectiveTypeEnum.ToString() : data.DisplayName;
                result.Add(new { x = p.x, z = p.z, label = number.ToString("00") + "  " + title });
                if (result.Count >= 80) break;
            }
            return result;
        }

        private static string Name(Unit unit)
        {
            var code = (unit.definition.code ?? "").Trim();
            var name = (unit.definition.unitName ?? "").Trim();
            if (!(unit is Aircraft)) return code.Length > 0 ? code : name;
            if (code.Length == 0 || name.StartsWith(code, StringComparison.OrdinalIgnoreCase)) return name;
            if (name.EndsWith(" " + code, StringComparison.OrdinalIgnoreCase))
                name = name.Substring(0, name.Length - code.Length - 1);
            return (code + " " + name).Trim();
        }

        private static string Symbol(Unit unit)
        {
            var plane = unit as Aircraft;
            if (plane != null)
            {
                var pilots = plane.pilots;
                return pilots != null && pilots.Length > 0 && pilots[0] != null &&
                    pilots[0].pilotType == Pilot.PilotType.Helo ? "helo" : "jet";
            }
            if (unit is Ship) return "ship";
            var code = (unit.definition.code ?? "").ToUpperInvariant();
            if (code.Contains("RDR") || code.Contains("RADAR")) return "radar";
            if (code.Contains("SAM") || code.Contains("SPAAG") || code == "AA") return "aa";
            if (unit is Building) return "bld";
            if (code.Contains("MBT") || code.Contains("TANK")) return "tank";
            if (code.Contains("APC") || code.Contains("MRAP") || code.Contains("IFV")) return "apc";
            return "truck";
        }

        private object Bases()
        {
            var hq = aircraft.NetworkHQ;
            if (hq == null) return null;
            var bases = new List<object>();
            foreach (var field in hq.GetAirbases())
            {
                if (field == null || field.center == null) continue;
                var p = field.center.GlobalPosition();
                if (!Finite(p.x) || !Finite(p.z)) continue;
                var strips = new List<float[]>();
                if (field.runways != null)
                {
                    foreach (var runway in field.runways)
                    {
                        if (runway == null || !runway.Landing || runway.Start == null || runway.End == null) continue;
                        var a = runway.Start.GlobalPosition();
                        var b = runway.End.GlobalPosition();
                        if (!Finite(a.x) || !Finite(a.z) || !Finite(b.x) || !Finite(b.z)) continue;
                        strips.Add(new[] { a.x, a.z, b.x, b.z });
                    }
                }
                bases.Add(new {
                    x = p.x, z = p.z,
                    label = field.SavedAirbase == null ? field.name : field.SavedAirbase.DisplayName,
                    friendly = field.CurrentHQ == hq, closed = field.disabled, strips
                });
            }
            return bases;
        }

        private object Route()
        {
            var display = DynamicMap.i;
            if (display == null || display.constructWaypoints == null) return null;
            var points = new List<object>();
            foreach (var p in display.constructWaypoints)
                if (Finite(p.x) && Finite(p.z)) points.Add(new { x = p.x, z = p.z });
            return points;
        }

        // Do not depend on map icon creation, contact filters or the current HUD selection.
        private object Outgoing(bool refresh)
        {
            var hq = aircraft.NetworkHQ;
            if (hq == null) { launches.Clear(); return null; }
            if (refresh)
            {
                scanned.Clear();
                launches.Clear();
                if (hq.factionUnits != null)
                    foreach (var id in hq.factionUnits) FindMissile(id);
                if (hq.trackingDatabase != null)
                    foreach (var id in hq.trackingDatabase.Keys) FindMissile(id);
            }
            var result = new List<object>(launches.Count);
            foreach (var missile in launches) AddMissile(missile, result);
            return result;
        }

        private void FindMissile(PersistentID id)
        {
            Unit unit;
            if (!scanned.Add(id) || !id.TryGetUnit(out unit)) return;
            var missile = unit as Missile;
            if (missile != null && !missile.disabled && missile.owner == aircraft) launches.Add(missile);
        }

        private void AddMissile(Missile missile, List<object> result)
        {
            if (missile == null || missile.disabled || missile.owner != aircraft) return;
            var p = missile.GlobalPosition();
            if (!Finite(p.x) || !Finite(p.z)) return;

            object target = null;
            Unit locked;
            GlobalPosition known;
            if (missile.targetID.TryGetUnit(out locked) && locked != null && !locked.disabled &&
                aircraft.NetworkHQ.TryGetKnownPosition(locked, out known) && Finite(known.x) && Finite(known.z))
                target = new { x = Math.Round(known.x), z = Math.Round(known.z) };

            result.Add(new {
                id = missile.GetInstanceID(), x = Math.Round(p.x), z = Math.Round(p.z),
                heading = Instruments.Measure(missile.transform.eulerAngles.y),
                label = Instruments.MissileName(missile), target
            });
        }

        private object Contacts()
        {
            var display = DynamicMap.i;
            var hq = aircraft.NetworkHQ;
            if (display == null || display.mapIcons == null || hq == null) return null;
            var result = new List<object>();
            var targets = aircraft.weaponManager == null ? null : aircraft.weaponManager.GetTargetList();
            foreach (var item in display.mapIcons)
            {
                var marker = item as UnitMapIcon;
                if (marker == null) continue;
                var unit = marker.unit;
                if (unit == null || unit == aircraft || unit is Missile || unit.disabled || unit.definition == null) continue;
                bool selected = (targets != null && targets.Contains(unit)) ||
                    (display.selectedIcons != null && display.selectedIcons.Contains(marker));
                if (result.Count >= 600 && !selected) continue;
                var faction = DynamicMap.GetFactionMode(unit.NetworkHQ, true);
                bool friendly = faction == FactionMode.Friendly;
                bool neutral = !friendly && faction != FactionMode.Enemy;
                GlobalPosition pos;
                if (friendly) pos = unit.GlobalPosition();
                else if (!hq.TryGetKnownPosition(unit, out pos)) continue;
                if (!Finite(pos.x) || !Finite(pos.z)) continue;

                var definition = unit.definition;
                bool observed = friendly;
                if (!friendly)
                {
                    TrackingInfo track;
                    observed = hq.trackingDatabase != null && hq.trackingDatabase.TryGetValue(unit.persistentID, out track)
                        && track != null && track.Observed();
                }
                var contact = new {
                    x = Math.Round(pos.x), z = Math.Round(pos.z), friendly, neutral, selected, observed,
                    id = unit.GetInstanceID(), symbol = Symbol(unit),
                    kind = unit is Aircraft ? "air" : unit is Ship ? "sea" : "land",
                    label = Name(unit),
                    heading = observed && (unit is Aircraft || definition.mapOrient) ? (int?)Mathf.RoundToInt(unit.transform.eulerAngles.y) : null
                };
                if (targets != null && targets.Count > 0 && targets[0] == unit) result.Insert(0, contact);
                else result.Add(contact);
            }
            return result;
        }
    }
}
