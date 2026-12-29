using System;
using System.Text;
using System.Threading;
using NuclearOptionCompanion;

// Runs the HTTP/WS transport without a game or any Unity dependencies.
internal static class ServerProbe
{
    public static void Main(string[] args)
    {
        if (args.Length > 0 && args[0] == "network") { NetworkProbe.Run(); return; }
        EjectionProbe.Run();
        StallProbe.Run();
        StartupProbe.Run();
        DamageProbe.Run();
        SplitBrakeProbe.Run();
        if (args.Length > 0 && args[0] == "checks") return;
        // Interactive probes never open a real network interface or persist settings.
        var server = new PanelServer(() => new string[0]);
        int port = server.Start(18789, "", Console.WriteLine);
        try
        {
            Console.WriteLine("Probe ready at http://127.0.0.1:" + port + "/");
            string previous = "";
            byte[] frame = Encoding.UTF8.GetBytes("{\"v\":7,\"state\":\"waiting\",\"pilot\":null,\"eject\":false}");
            int tick = 0;
            for (int i = 0; i < 2400; i++)
            {
                server.Saves.Poll((nextPort, address) => Console.WriteLine("Probe port: " + nextPort));
                if (server.HasSubscribers)
                {
                    if (args.Length > 0 && args[0] == "fixture")
                    {
                        // Leave time for the 4.4 s boot and a visible online interval on B.
                        int phase = tick++ % 175;
                        string id = phase < 50 ? "a" : phase < 95 ? "eject" : phase < 105 ? "waiting" : phase < 115 ? "cold" : "b";
                        if (id != previous)
                        {
                            if (id != "b") server.ClearChart();
                            if (id == "a" || id == "cold")
                            {
                                var chart = id == "cold" ? "b" : "a";
                                string path = "/chart/" + new string(chart[0], 32) + "/";
                                var png = System.IO.File.ReadAllBytes("package/icon.png");
                                server.SetChartFile(path + "map.png", png);
                                server.SetChartFile(path + "overlay.json", System.IO.File.ReadAllBytes(".local/" + chart + ".json"));
                            }
                            frame = System.IO.File.ReadAllBytes(".local/" + id + ".frame");
                            previous = id;
                        }
                    }
                    server.Publish((byte[])frame.Clone());
                }
                Thread.Sleep(100);
            }
        }
        finally { server.Stop(); }
    }
}
