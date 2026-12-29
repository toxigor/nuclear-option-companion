using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using NuclearOptionCompanion;

// Both listeners and every client use loopback. No adapter, profile or firewall changes.
internal static class NetworkProbe
{
    private const string Local = "127.0.0.1";
    private const string Device = "127.0.0.2";
    private const string Route = "/settings/network";
    private static int savedPort;
    private static volatile bool rejectSave;
    private static volatile bool running;
    private static int assertions;

    private static void Check(bool ok, string label)
    {
        if (!ok) throw new Exception("Network test failed: " + label);
        assertions++;
    }

    private static int Port(TcpListener listener)
    {
        return ((IPEndPoint)listener.LocalEndpoint).Port;
    }

    private static int FreePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        try { return Port(listener); }
        finally { listener.Stop(); }
    }

    private static bool IsClosed(string ip, int port)
    {
        using (var client = new TcpClient())
        {
            try { client.Connect(ip, port); return false; }
            catch (SocketException) { return true; }
        }
    }

    private static string Selection(int port, string ip = "")
    {
        return "{\"port\":" + port + ",\"lan\":" + (ip == "" ? "false" : "true") +
            ",\"address\":\"" + ip + "\"}";
    }

    private static string Request(int port, string ip = Local, string path = Route, string body = null,
        int status = 200, string host = null, string origin = null, bool tag = true,
        string extra = "", bool split = false, string mime = "application/json")
    {
        using (var client = new TcpClient(ip, port))
        using (var stream = client.GetStream())
        {
            stream.ReadTimeout = 5000;
            string authority = host ?? ip + ":" + port;
            var headers = (body == null ? "GET" : "POST") + " " + path + " HTTP/1.1\r\nHost: " +
                authority + "\r\n" + (tag ? "X-Companion: 1\r\n" : "") + extra;
            if (body != null)
            {
                headers += "Content-Type: " + mime + "\r\nContent-Length: " + body.Length + "\r\n";
                if (origin == null) origin = "http://" + authority;
            }
            if (!String.IsNullOrEmpty(origin)) headers += "Origin: " + origin + "\r\n";
            var first = Encoding.ASCII.GetBytes(headers + "\r\n" + (split ? "" : body));
            stream.Write(first, 0, first.Length);
            if (split)
            {
                Thread.Sleep(15);
                var remaining = Encoding.ASCII.GetBytes(body);
                stream.Write(remaining, 0, remaining.Length);
            }
            string response = new StreamReader(stream).ReadToEnd();
            Check(response.StartsWith("HTTP/1.1 " + status + " "), path + " HTTP " + status + " got " + response);
            return response.Substring(response.IndexOf("\r\n\r\n", StringComparison.Ordinal) + 4);
        }
    }

    private static ClientWebSocket Subscribe(string ip, int port)
    {
        var socket = new ClientWebSocket();
        var host = ip + ":" + port;
        socket.Options.Proxy = null;
        socket.Options.SetRequestHeader("Origin", "http://" + host);
        using (var timeout = new CancellationTokenSource(4000))
            socket.ConnectAsync(new Uri("ws://" + host + "/stream"), timeout.Token).GetAwaiter().GetResult();
        return socket;
    }

    private static void Receive(ClientWebSocket socket, string value)
    {
        var buffer = new byte[64];
        using (var timeout = new CancellationTokenSource(4000))
        {
            var msg = socket.ReceiveAsync(new ArraySegment<byte>(buffer), timeout.Token).GetAwaiter().GetResult();
            Check(msg.MessageType == WebSocketMessageType.Text && Encoding.UTF8.GetString(buffer, 0, msg.Count) == value,
                "expected " + value);
        }
    }

    private static void Persist(int port, string address)
    {
        if (rejectSave) throw new IOException("simulated configuration write failure");
        savedPort = port;
    }

    internal static void Run()
    {
        foreach (var ip in new[] { "10.0.0.1", "172.16.0.1", "172.31.255.254", "192.168.0.1" })
            Check(NetworkSettings.IsPrivate(IPAddress.Parse(ip)), ip);
        foreach (var ip in new[] { "0.0.0.0", "::1", "127.0.0.1", "169.254.1.2", "172.32.0.1", "203.0.113.1" })
            Check(!NetworkSettings.IsPrivate(IPAddress.Parse(ip)), ip);
        foreach (int blocked in new int[] { -1, 0, 80, 1023, 2049, 6000, 6667, 10080, 65536 })
            Check(!NetworkSettings.ValidPort(blocked), "blocked port " + blocked);
        Check(NetworkSettings.ValidPort(1024) && NetworkSettings.ValidPort(65535), "port boundaries");
        var server = new PanelServer(() => new[] { Device });
        var pump = new Thread(() => {
            while (running)
            {
                try { server.Saves.Poll(Persist); }
                catch (IOException) { }
                Thread.Sleep(10);
            }
        });
        running = true;
        pump.Start();
        try
        {
            int port = server.Start(FreePort(), "", Console.WriteLine);
            string enable = Selection(port, Device);
            Check(Request(port).Contains("\"lan\":false"), "default loopback");
            Check(IsClosed(Device, port), "disabled listener");
            Request(port, host: "localhost:" + port);
            Request(port, host: "unrelated.test:" + port, status: 400);
            Request(port, tag: false, status: 403);
            Request(port, body: enable, origin: "", status: 403);
            Request(port, body: enable, origin: "http://unrelated.test", status: 403);
            Request(port, body: enable, tag: false, status: 403);
            Request(port, body: enable, mime: "text/plain", status: 400);
            Request(port, body: enable, extra: "Host: localhost\r\n", status: 400);
            Request(port, body: enable, extra: "Transfer-Encoding: chunked\r\n", status: 400);
            Request(port, body: new string('a', 513), status: 400);
            Request(port, body: "{broken", status: 400);
            Request(port, body: enable.Replace("{", "{\"lan\":false,"), status: 400);
            Request(port, body: Selection(6000), status: 400);
            Request(port, body: Selection(port, "0.0.0.0"), status: 400);
            Request(port, body: Selection(port, "192.168.1.2"), status: 400);
            Request(port, path: "/stream", origin: "http://unrelated.test", status: 403);
            Request(port, path: "/stream", body: enable, status: 405);
            Check(savedPort == 0, "no invalid requests persisted");

            rejectSave = true;
            Check(Request(port, body: enable, status: 500).Contains("\"save\""), "save rejected");
            Check(IsClosed(Device, port), "rollback on failure");
            rejectSave = false;
            Check(Request(port, body: enable, split: true).Contains("\"lan\":true"), "LAN activated");
            Check(savedPort == port, "main thread saved");
            Request(port, Device, "/");
            Request(port, Device, status: 403);
            Request(port, Device, body: Selection(port), status: 403);
            Request(port, Device, host: Local + ":" + port, status: 400);
            server.SetChartFile("/chart/test/overlay.json", Encoding.UTF8.GetBytes("{}"));
            Check(Request(port, Device, "/chart/test/overlay.json") == "{}", "shared chart");
            Request(port, Device, "/chart/test/overlay.json", origin: "http://unrelated.test", status: 403);

            var held = new TcpListener(IPAddress.Parse(Device), 0);
            held.Start();
            try
            {
                int busy = Port(held);
                Check(Request(port, body: Selection(busy, Device), status: 409).Contains("\"busy\""), "LAN port occupied");
                Check(savedPort == port && IsClosed(Local, busy), "no partial rebind");
                Request(port, Device, "/");
            }
            finally { held.Stop(); }

            using (var first = Subscribe(Local, port))
            using (var second = Subscribe(Device, port))
            {
                server.Publish(Encoding.UTF8.GetBytes("first"));
                Receive(first, "first");
                Receive(second, "first");
                Request(port, body: Selection(port));
                Check(IsClosed(Device, port), "LAN disabled");
                server.Publish(Encoding.UTF8.GetBytes("second"));
                Receive(first, "second");
                bool disconnected = false;
                try { Receive(second, "second"); }
                catch (WebSocketException) { disconnected = true; }
                Check(disconnected, "previous LAN subscriber disconnected");
            }
            int next = FreePort();
            Request(port, body: Selection(next, Device));
            Check(IsClosed(Local, port) && next == savedPort, "old local port closed");
            Request(next, Device, "/");
            Request(next);
            Console.WriteLine("Network checks passed: " + assertions);
        }
        finally
        {
            running = false;
            pump.Join();
            server.Stop();
        }
    }
}
