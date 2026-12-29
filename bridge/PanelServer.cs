using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;

namespace NuclearOptionCompanion
{
    // All socket work runs on worker threads. A slow reader skips intermediate samples.
    internal sealed class PanelServer
    {
        private sealed class Endpoint
        {
            internal readonly TcpListener Listener;
            internal readonly string Host;
            internal readonly int Port;
            internal readonly string Address;
            internal readonly bool Local;
            internal readonly HashSet<TcpClient> Clients = new HashSet<TcpClient>();
            internal volatile bool Closed;

            internal Endpoint(string address, int port)
            {
                Local = address == "";
                Address = address;
                IPAddress ip = Local ? IPAddress.Loopback : IPAddress.Parse(address);
                Listener = new TcpListener(ip, port);
                Listener.ExclusiveAddressUse = true;
                try { Listener.Start(12); }
                catch { Listener.Stop(); throw; }
                Port = ((IPEndPoint)Listener.LocalEndpoint).Port;
                Host = ip + ":" + Port;
            }

            internal void Close(TcpClient except = null)
            {
                Closed = true;
                Listener.Stop();
                TcpClient[] copy;
                lock (Clients)
                {
                    copy = new TcpClient[Clients.Count];
                    Clients.CopyTo(copy);
                }
                foreach (var client in copy) if (client != except) client.Close();
            }
        }

        private Endpoint local;
        private Endpoint lan;
        private readonly object lifecycle = new object();
        private int changing;
        private readonly Func<string[]> getAddresses;
        internal readonly NetworkSaveQueue Saves = new NetworkSaveQueue();
        private readonly CancellationTokenSource stop = new CancellationTokenSource();
        private readonly Dictionary<string, byte[]> pages = new Dictionary<string, byte[]>();
        private readonly Dictionary<string, byte[]> chart = new Dictionary<string, byte[]>();
        private volatile byte[] latest;
        private int subscribers;

        internal PanelServer(Func<string[]> getAddresses = null)
        {
            this.getAddresses = getAddresses ?? NetworkSettings.LocalAddresses;
            var assembly = Assembly.GetExecutingAssembly();
            foreach (string key in assembly.GetManifestResourceNames())
            {
                if (!key.StartsWith("public/", StringComparison.Ordinal)) continue;
                using (var input = assembly.GetManifestResourceStream(key))
                using (var buffer = new MemoryStream())
                {
                    input.CopyTo(buffer);
                    pages.Add(key.Substring(6), buffer.ToArray());
                }
            }
            if (!pages.ContainsKey("/index.html")) throw new InvalidDataException("Panel assets missing");
        }

        internal bool HasSubscribers { get { return Volatile.Read(ref subscribers) > 0; } }
        internal void Publish(byte[] json) { latest = json; }

        // Values are immutable. Never hold the lock while writing to a socket.
        internal void SetChartFile(string path, byte[] content)
        {
            lock (chart) chart[path] = content;
        }

        internal void ClearChart()
        {
            lock (chart) chart.Clear();
        }

        internal int Start(int port, string address, Action<string> warn)
        {
            if (!NetworkSettings.ValidPort(port))
            {
                warn("Invalid configured port. Starting on loopback only.");
                port = NetworkSettings.DefaultPort;
                address = "";
            }
            try { local = new Endpoint("", port); }
            catch (SocketException)
            {
                warn("Configured port unavailable. Starting on a free loopback port only.");
                local = new Endpoint("", 0);
                address = "";
            }
            if (!String.IsNullOrEmpty(address))
            {
                if (Array.IndexOf(getAddresses(), address) >= 0)
                {
                    try { lan = new Endpoint(address, local.Port); }
                    catch (SocketException) { }
                }
                if (lan == null) warn("Configured LAN address unavailable. Using loopback only.");
            }
            StartAccepting(local);
            if (lan != null) StartAccepting(lan);
            return local.Port;
        }

        internal void Stop()
        {
            lock (lifecycle)
            {
                stop.Cancel();
                Saves.Cancel();
                if (local != null) local.Close();
                if (lan != null) lan.Close();
            }
        }

        private void StartAccepting(Endpoint endpoint)
        {
            Task.Run(() => Accept(endpoint));
        }

        private void Accept(Endpoint endpoint)
        {
            while (!endpoint.Closed)
            {
                TcpClient client;
                try { client = endpoint.Listener.AcceptTcpClient(); }
                catch (ObjectDisposedException) { return; }
                catch (InvalidOperationException) { return; }
                catch (SocketException) { if (!endpoint.Closed) Thread.Sleep(100); continue; }
                lock (endpoint.Clients)
                {
                    if (endpoint.Closed || endpoint.Clients.Count >= 16) { client.Close(); continue; }
                    endpoint.Clients.Add(client);
                }
                Task.Run(() => Serve(client, endpoint));
            }
        }

        private async Task Serve(TcpClient client, Endpoint endpoint)
        {
            try
            {
                client.NoDelay = true;
                client.ReceiveTimeout = client.SendTimeout = 3000;
                using (var stream = client.GetStream())
                {
                    var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    bool post;
                    byte[] extra;
                    string route = Request(stream, headers, out post, out extra);
                    string host, origin;
                    if (route == null || !headers.TryGetValue("Host", out host) ||
                        (host != endpoint.Host && !(endpoint.Local && host == "localhost:" + endpoint.Port)))
                    {
                        Error(stream, "400 Bad Request", "invalid");
                        return;
                    }
                    var remote = ((IPEndPoint)client.Client.RemoteEndPoint).Address;
                    if ((!IPAddress.IsLoopback(remote) && (endpoint.Local || !NetworkSettings.IsPrivate(remote))) ||
                        (headers.TryGetValue("Origin", out origin) ? origin != "http://" + host : post))
                    {
                        Error(stream, "403 Forbidden", "forbidden");
                        return;
                    }
                    if (route == "/settings/network")
                    {
                        string tag;
                        if (!endpoint.Local || !headers.TryGetValue("X-Companion", out tag) || tag != "1")
                        {
                            Error(stream, "403 Forbidden", "forbidden");
                            return;
                        }
                        Settings(client, stream, endpoint, post, headers, extra);
                        return;
                    }
                    if (post)
                    {
                        Error(stream, "405 Method Not Allowed", "invalid");
                        return;
                    }
                    if (route == "/stream")
                    {
                        await Upgrade(stream, headers, host).ConfigureAwait(false);
                        return;
                    }
                    byte[] page;
                    if (route.StartsWith("/chart/", StringComparison.Ordinal))
                    {
                        lock (chart) chart.TryGetValue(route, out page);
                    }
                    else pages.TryGetValue(route == "/" ? "/index.html" : route, out page);
                    if (page == null)
                    {
                        Write(stream, "HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
                        return;
                    }
                    string mime = route.EndsWith(".png") ? "image/png" :
                        route.EndsWith(".json") ? "application/json" :
                        route.EndsWith(".js") ? "text/javascript" :
                        route.EndsWith(".css") ? "text/css" : "text/html";
                    Reply(stream, "200 OK", mime, page);
                }
            }
            catch (IOException) { }
            catch (SocketException) { }
            catch (WebSocketException) { }
            catch (ObjectDisposedException) { }
            catch (OperationCanceledException) { }
            finally
            {
                lock (endpoint.Clients) endpoint.Clients.Remove(client);
                client.Close();
            }
        }

        private void Settings(TcpClient client, NetworkStream stream, Endpoint source, bool post,
            Dictionary<string,string> headers, byte[] extra)
        {
            string[] addresses = getAddresses();
            if (post)
            {
                string mime, length;
                int size;
                if (!headers.TryGetValue("Content-Type", out mime) ||
                    !mime.Split(';')[0].Trim().Equals("application/json", StringComparison.OrdinalIgnoreCase) ||
                    !headers.TryGetValue("Content-Length", out length) ||
                    !Int32.TryParse(length, NumberStyles.None, CultureInfo.InvariantCulture, out size) ||
                    size < 1 || size > 512 || extra.Length > size)
                {
                    Error(stream, "400 Bad Request", "invalid");
                    return;
                }
                byte[] body = new byte[size];
                extra.CopyTo(body, 0);
                for (int used = extra.Length; used < size; )
                {
                    int n = stream.Read(body, used, size - used);
                    if (n == 0) return;
                    used += n;
                }
                int port;
                string address;
                string error = NetworkSettings.Parse(body, addresses, out port, out address);
                if (error != null)
                {
                    Error(stream, "400 Bad Request", error);
                    return;
                }
                error = Rebind(source, client, port, address);
                if (error != null)
                {
                    Error(stream, error == "save" ? "500 Internal Server Error" : "409 Conflict", error);
                    return;
                }
            }
            int currentPort;
            string currentAddress;
            lock (lifecycle)
            {
                currentPort = local.Port;
                currentAddress = lan == null ? "" : lan.Address;
            }
            var snapshot = new {
                port = currentPort, lan = currentAddress != "", address = currentAddress, addresses
            };
            Reply(stream, "200 OK", "application/json", Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(snapshot)));
        }

        // Only one change can be in flight. Reserve both addresses while the old
        // listeners still work. Failed binds or saves leave the old pair intact.
        private string Rebind(Endpoint source, TcpClient client, int port, string address)
        {
            if (Interlocked.CompareExchange(ref changing, 1, 0) != 0) return "busy";
            Endpoint nextLocal = null, nextLan = null;
            var oldLocal = local;
            var oldLan = lan;
            try
            {
                if (source != oldLocal || stop.IsCancellationRequested) return "busy";
                nextLocal = port == oldLocal.Port ? oldLocal : new Endpoint("", port);
                if (address != "")
                    nextLan = oldLan != null && oldLan.Address == address && oldLan.Port == port
                        ? oldLan : new Endpoint(address, port);
                if (!Saves.Save(port, address)) return "save";
                lock (lifecycle)
                {
                    if (stop.IsCancellationRequested) return "save";
                    local = nextLocal;
                    lan = nextLan;
                    if (oldLan != lan && oldLan != null) oldLan.Close();
                    if (oldLocal != local)
                    {
                        oldLocal.Close(client); // The POST still needs its response on the old port.
                        StartAccepting(local);
                    }
                    if (oldLan != lan && lan != null) StartAccepting(lan);
                }
                return null;
            }
            catch (SocketException) { return "busy"; }
            finally
            {
                if (nextLocal != null && nextLocal != local) nextLocal.Close();
                if (nextLan != null && nextLan != lan) nextLan.Close();
                Interlocked.Exchange(ref changing, 0);
            }
        }

        private static void Reply(Stream stream, string status, string mime, byte[] body)
        {
            Write(stream, "HTTP/1.1 " + status + "\r\nContent-Type: " + mime +
                "\r\nCache-Control: no-store\r\nCross-Origin-Resource-Policy: same-origin" +
                "\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY" +
                "\r\nConnection: close\r\nContent-Length: " + body.Length + "\r\n\r\n");
            stream.Write(body, 0, body.Length);
        }

        private static void Error(Stream stream, string status, string code)
        {
            Reply(stream, status, "application/json", Encoding.ASCII.GetBytes("{\"error\":\"" + code + "\"}"));
        }

        private static string Request(NetworkStream stream, Dictionary<string,string> headers,
            out bool post, out byte[] extra)
        {
            post = false;
            extra = null;
            var buf = new byte[8192];
            int used = 0;
            while (used < buf.Length)
            {
                int n = stream.Read(buf, used, buf.Length - used);
                if (n == 0) return null;
                used += n;
                string text = Encoding.ASCII.GetString(buf, 0, used);
                int end = text.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                if (end < 0) continue;
                string[] lines = text.Substring(0, end).Split(new[] { "\r\n" }, StringSplitOptions.None);
                if (lines.Length < 1) return null;
                string[] first = lines[0].Split(' ');
                if (first.Length != 3 || (first[0] != "GET" && first[0] != "POST") || first[2] != "HTTP/1.1")
                    return null;
                post = first[0] == "POST";
                for (int i = 1; i < lines.Length; i++)
                {
                    int colon = lines[i].IndexOf(':');
                    if (colon < 1) return null;
                    string key = lines[i].Substring(0, colon);
                    if (headers.ContainsKey(key) || key.Trim() != key) return null;
                    headers.Add(key, lines[i].Substring(colon + 1).Trim());
                }
                if (headers.ContainsKey("Transfer-Encoding")) return null;
                if (post)
                {
                    extra = new byte[used - end - 4];
                    Array.Copy(buf, end + 4, extra, 0, extra.Length);
                }
                return first[1].Split('?')[0];
            }
            return null;
        }

        private static void Write(Stream stream, string text)
        {
            var data = Encoding.ASCII.GetBytes(text);
            stream.Write(data, 0, data.Length);
        }

        private async Task Upgrade(NetworkStream stream, Dictionary<string,string> headers, string host)
        {
            string origin, upgrade, key, version;
            if (!headers.TryGetValue("Origin", out origin) || origin != "http://" + host ||
                !headers.TryGetValue("Upgrade", out upgrade) || !upgrade.Equals("websocket", StringComparison.OrdinalIgnoreCase) ||
                !headers.TryGetValue("Sec-WebSocket-Version", out version) || version != "13" ||
                !headers.TryGetValue("Sec-WebSocket-Key", out key) || key.Length != 24)
            {
                Write(stream, "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
                return;
            }
            string accept;
            using (var sha = SHA1.Create())
                accept = Convert.ToBase64String(sha.ComputeHash(Encoding.ASCII.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
            Write(stream, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
            stream.ReadTimeout = Timeout.Infinite;
            using (var socket = WebSocket.CreateFromStream(stream, true, null, Timeout.InfiniteTimeSpan))
            {
                if (Interlocked.Increment(ref subscribers) == 1) latest = null;
                try { await StreamFrames(socket, stop.Token).ConfigureAwait(false); }
                finally { Interlocked.Decrement(ref subscribers); }
            }
        }

        private async Task StreamFrames(WebSocket socket, CancellationToken token)
        {
            var input = socket.ReceiveAsync(new ArraySegment<byte>(new byte[128]), token);
            byte[] sent = null;
            while (!input.IsCompleted && !token.IsCancellationRequested)
            {
                byte[] frame = latest;
                if (frame != null && frame != sent)
                {
                    await socket.SendAsync(new ArraySegment<byte>(frame), WebSocketMessageType.Text, true, token).ConfigureAwait(false);
                    sent = frame;
                }
                await Task.Delay(25, token).ConfigureAwait(false);
            }
            if (token.IsCancellationRequested) return;
            var received = await input.ConfigureAwait(false);
            var status = received.MessageType == WebSocketMessageType.Close
                ? WebSocketCloseStatus.NormalClosure : WebSocketCloseStatus.PolicyViolation;
            await socket.CloseOutputAsync(status, "", token).ConfigureAwait(false);
        }
    }
}
