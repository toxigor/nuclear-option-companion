using System;
using System.Text;
using BepInEx;
using BepInEx.Bootstrap;
using BepInEx.Configuration;
using UnityEngine;

namespace NuclearOptionCompanion
{
    [BepInPlugin("io.nuclearoption.companion", "Nuclear Option Companion", BuildInfo.Version)]
    [BepInProcess("NuclearOption.exe")]
    public sealed class Plugin : BaseUnityPlugin
    {
        private PanelServer server;
        private ChartFeed chart;
        private readonly HealthMonitor health = new HealthMonitor();
        private readonly DamageMonitor damage = new DamageMonitor();
        private readonly EjectionMonitor ejection = new EjectionMonitor();
        private readonly StartupMonitor startup = new StartupMonitor();
        private float nextSample;
        private float nextWarning;
        private string lastState;
        private ConfigEntry<int> configuredPort;
        private ConfigEntry<string> configuredAddress;
        private Action<int, string> saveNetwork;

        private void Awake()
        {
            try
            {
                configuredPort = Config.Bind("Server", "Port", NetworkSettings.DefaultPort,
                    "HTTP and WebSocket port. Use the panel on the gaming PC to change it.");
                configuredAddress = Config.Bind("Server", "LanAddress", "",
                    "Optional private IPv4 address. Empty = local only. LAN has no password or encryption.");
                saveNetwork = SaveNetwork;
                var manager = Chainloader.ManagerObject;
                if (manager != null)
                {
                    manager.hideFlags |= HideFlags.HideAndDontSave;
                    DontDestroyOnLoad(manager);
                }
                server = new PanelServer();
                chart = new ChartFeed(server);
                int port = server.Start(configuredPort.Value, configuredAddress.Value, text => Logger.LogWarning(text));
                Logger.LogInfo("Companion ready at http://127.0.0.1:" + port + "/");
            }
            catch (Exception error)
            {
                OnDestroy();
                Logger.LogError("Companion could not start: " + error);
            }
        }

        private void SaveNetwork(int port, string address)
        {
            int oldPort = configuredPort.Value;
            string oldAddress = configuredAddress.Value;
            bool auto = Config.SaveOnConfigSet;
            try
            {
                Config.SaveOnConfigSet = false;
                configuredPort.Value = port;
                configuredAddress.Value = address;
                Config.Save();
            }
            catch
            {
                configuredPort.Value = oldPort;
                configuredAddress.Value = oldAddress;
                throw;
            }
            finally { Config.SaveOnConfigSet = auto; }
            Logger.LogInfo("Companion settings saved for port " + port + (address == "" ? " (local only)" : " (LAN enabled)"));
        }

        private void Update()
        {
            if (server == null) return;
            try { server.Saves.Poll(saveNetwork); }
            catch (Exception error) { Logger.LogError("Could not save Companion network settings: " + error); }
            if (Time.unscaledTime < nextSample) return;
            nextSample = Time.unscaledTime + 0.05f;
            if (!server.HasSubscribers) { chart.Clear(); health.Clear(); damage.Clear(); ejection.Clear(); startup.Clear(); return; }

            string state;
            string json;
            try
            {
                json = Instruments.Sample(out state, message => Logger.LogWarning(message), chart, health, ejection, startup, damage);
            }
            catch (Exception error)
            {
                state = "error";
                json = "{\"v\":7,\"state\":\"error\"}";
                if (Time.unscaledTime >= nextWarning)
                {
                    Logger.LogWarning("Telemetry unavailable: " + error);
                    nextWarning = Time.unscaledTime + 15f;
                }
            }
            if (state != "live") { chart.Clear(); health.Clear(); damage.Clear(); startup.Clear(); }
            if (state != lastState) Logger.LogInfo("Companion state = " + state);
            lastState = state;
            server.Publish(Encoding.UTF8.GetBytes(json));
        }

        private void OnDestroy()
        {
            damage.Clear();
            ejection.Clear();
            startup.Clear();
            if (server != null) server.Stop();
            server = null;
        }
    }
}
