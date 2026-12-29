using System;
using System.Collections.Generic;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace NuclearOptionCompanion
{
    internal static class NetworkSettings
    {
        internal const int DefaultPort = 8788;

        // Ports blocked by browsers under the Fetch bad-port rules, above 1023.
        private static readonly int[] blocked = {
            1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000,
            6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080
        };

        internal static bool ValidPort(int port)
        {
            return port >= 1024 && port <= 65535 && Array.IndexOf(blocked, port) < 0;
        }

        internal static bool IsPrivate(IPAddress ip)
        {
            if (ip.AddressFamily != AddressFamily.InterNetwork) return false;
            var b = ip.GetAddressBytes();
            return b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) ||
                (b[0] == 192 && b[1] == 168);
        }

        internal static string[] LocalAddresses()
        {
            var result = new List<string>();
            try
            {
                foreach (var adapter in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (adapter.OperationalStatus != OperationalStatus.Up ||
                        adapter.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    foreach (var item in adapter.GetIPProperties().UnicastAddresses)
                    {
                        if (!IsPrivate(item.Address)) continue;
                        var value = item.Address.ToString();
                        if (!result.Contains(value)) result.Add(value);
                    }
                }
            }
            catch (NetworkInformationException) { }
            catch (SocketException) { }
            catch (NotSupportedException) { }
            catch (NotImplementedException) { }
            result.Sort(StringComparer.Ordinal);
            return result.ToArray();
        }

        // No deserialization into runtime types. Only accept an explicit, complete
        // selection from the current interface list, never a hostname or wildcard.
        internal static string Parse(byte[] body, string[] addresses, out int port, out string address)
        {
            port = 0;
            address = "";
            try
            {
                var json = JObject.Parse(Encoding.UTF8.GetString(body), new JsonLoadSettings {
                    DuplicatePropertyNameHandling = DuplicatePropertyNameHandling.Error
                });
                if (json.Count != 3 || json["port"] == null || json["lan"] == null || json["address"] == null ||
                    json["port"].Type != JTokenType.Integer || json["lan"].Type != JTokenType.Boolean ||
                    json["address"].Type != JTokenType.String) return "invalid";
                if (!Int32.TryParse(json["port"].ToString(), out port) || !ValidPort(port)) return "port";
                address = (string)json["address"];
                if ((bool)json["lan"] ? Array.IndexOf(addresses, address) < 0 : address != "") return "address";
                return null;
            }
            catch (JsonException) { return "invalid"; }
        }
    }

    // The worker reserves the new sockets before requesting a save. Only the
    // main thread touches BepInEx and its setting-changed events. It never waits
    // for networking. A timed-out request must not be saved on a later frame.
    internal sealed class NetworkSaveQueue
    {
        private sealed class Request
        {
            internal int Port;
            internal string Address;
            internal readonly TaskCompletionSource<bool> Result = new TaskCompletionSource<bool>();
        }
        private Request pending;

        internal bool Save(int port, string address)
        {
            var request = new Request { Port = port, Address = address };
            if (Interlocked.CompareExchange(ref pending, request, null) != null) return false;
            if (!request.Result.Task.Wait(3000) &&
                Interlocked.CompareExchange(ref pending, null, request) == request) return false;
            return request.Result.Task.Result;
        }

        internal void Poll(Action<int, string> persist)
        {
            var request = Interlocked.Exchange(ref pending, null);
            if (request == null) return;
            bool saved = false;
            try
            {
                persist(request.Port, request.Address);
                saved = true;
            }
            finally { request.Result.SetResult(saved); }
        }

        internal void Cancel()
        {
            var request = Interlocked.Exchange(ref pending, null);
            if (request != null) request.Result.SetResult(false);
        }
    }
}
