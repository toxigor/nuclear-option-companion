# Nuclear Option Companion

Keep the mission map open while you fly. Put your instruments, weapons, countermeasures and damage display on a second monitor, or use a tablet on your home network. The panel runs in a browser. Only the gaming PC needs the mod.

**Early Access · Windows · Nuclear Option 0.35.4**

An independent, entirely fan-made mod by **ToxIgor** for [Nuclear Option](https://store.steampowered.com/app/2168680/). [Shockfront Studios](https://linktr.ee/shockfrontstudios) develops and publishes the game. ToxIgor has no affiliation with the studio.

> **Rights holder notice · [EULA §5.2](https://store.steampowered.com//eula/2168680_eula_0)**
>
> This project is an unofficial community modification and is not affiliated with, sponsored by, or endorsed by Shockfront Studios Pty Ltd. Original Nuclear Option assets, vehicle designs, audio, and code are Copyright Shockfront Studios Pty Ltd 2026. All rights reserved.
>
> Nuclear Option, the Nuclear Option logo, Shockfront Studios, the Shockfront Studios logo, and all associated logos, illustrations, images, names, vehicles, aircraft, locations, weapons, characters, and the distinctive likeness thereof, are either ® or ™, and/or © Shockfront Studios Pty Ltd, variably registered around the world. Developed and published by Shockfront Studios Pty Ltd. All other trademarks, logos, and copyrights are property of their respective owners.

**[Illustrated guide](https://toxigor.github.io/nuclear-option-companion/guide/) · [Русская инструкция](https://github.com/toxigor/nuclear-option-companion/blob/main/README.ru.md) · [Interactive demo](https://toxigor.github.io/nuclear-option-companion/demo/)**

## Install on the gaming PC

1. Use a legally acquired copy of Nuclear Option. In **Thunderstore Mod Manager** select Nuclear Option and the profile you play with. Install **BepInExPack 5.4.2305** first. Local imports do not install dependencies for you.
2. From [GitHub Releases](https://github.com/toxigor/nuclear-option-companion/releases), download the **NuclearOptionCompanion** ZIP attached to the release. GitHub’s *Source code* archives contain the project files only.
3. Open **Settings → Import local mod** and select the ZIP without extracting it. Enable a single copy of Companion and start the game with **Modded**.
4. Open [http://127.0.0.1:8788/](http://127.0.0.1:8788/) on that PC. **WAITING** in the menu is normal. Enter an aircraft to see **LIVE**. A cold cockpit can stay on **STANDBY** until engine start.

Move the tab to the other screen and press **F11** or the fullscreen button. **Display** controls colour and scale. **Metric / Aviation** switches units. A dash means a measurement is unavailable. See the [illustrated guide](https://toxigor.github.io/nuclear-option-companion/guide/) for each instrument and warning.

## Use a phone, tablet or another computer

**LAN is off by default.** Turn it on only on a trusted network. Anyone who can connect can read the map and telemetry. There is no password or encryption. Never forward this port to the internet.

1. On the gaming PC, open the local address above and exit **Demo**. Go to **Display → Network** and select **This PC + LAN**.
2. Choose the gaming PC’s private IPv4 address on the same network as your device. If there are several, choose the home Wi-Fi or Ethernet adapter. Use **Refresh** after changing networks.
3. Leave port **8788** or choose an available browser-compatible port from **1024–65535**. Select **Apply**. Open the exact **LAN** address shown on the other device. Its own `127.0.0.1` points back to itself.
4. To stop sharing, choose **This PC only → Apply**. To change just the port, keep this option selected. The local tab switches to the new port. Reopen the new address on other devices.

## Security and privacy

- **Game data.** The plugin reads your pilot rank and in-game funds, aircraft position and instruments, systems, stores, damage and warnings. Map data includes terrain, objectives, routes, airfields, tracked units and missiles. The feed has no dedicated fields for Steam IDs, player names or chat. Mission labels can contain custom text.
- **Connections.** The browser loads the page and map over HTTP and receives telemetry over WebSocket from the same host and port. The panel cannot send flight commands. Network settings are accessible only through the local address on the gaming PC. Other software on that PC can also access the local server.
- **Storage.** The browser remembers display and map preferences for each address. BepInEx stores the network configuration and may log the listening address, connection state and errors. Review logs before sharing. Companion does not record flights, send telemetry to external services, run analytics or check for updates.
- **Demo.** Switching to Demo disconnects that tab from the game. The public demo uses synthetic data only.

## Fair play

We build Companion for immersion and quality of life. We won't develop cheats or features that give players an unfair advantage.

We've taken care to show only information the game already makes available to you. For example, enemy positions come from your side’s tracking data. A question mark indicates the last known position after contact is lost.

If you think Companion reveals extra information or gives an unfair advantage, please [open an issue](https://github.com/toxigor/nuclear-option-companion/issues/new/choose). Compare what the panel and the game showed at the same moment. Include game and mod versions, mission and game mode if possible.

## Troubleshooting

**No connection?** Check that the correct profile started with **Modded**. In the profile’s `BepInEx/LogOutput.log`, find **Companion ready** for the startup URL. If the configured port was busy at startup, the server may have picked a different local port.

**The second device cannot connect?** Test on the PC first. Check the active LAN address and port, the selected adapter and whether the network isolates clients. Check the firewall rules for the trusted private network. Keep firewall protection enabled.

**No Network menu?** Use the local address on the gaming PC outside Demo. Remote clients and the online demo have no network controls. To recover with the game closed, set `Port = 8788` and clear `LanAddress` in the `[Server]` section of `BepInEx/config/io.nuclearoption.companion.cfg`.

**Missing readings?** Availability varies by aircraft and game version. Fire warnings can be incomplete. **OFFLINE** in the header means the connection dropped. An engine marked **OFFLINE** has its ignition off.

**Uninstalling?** Disable Companion in the profile and restart the game. Other mods may still need BepInEx.

## License and credits

Free for noncommercial use under the terms below. See **Display → Third-party licenses** for the Vue and Vite MIT notices and the Barlow and Space Mono SIL Open Font Licenses. [BepInEx](https://github.com/BepInEx/BepInEx/blob/v5.4.23.5/LICENSE) is installed separately.

## Inspired by

- [GlassPanel](https://github.com/patrickryan01/no-glass-panel) by patrickryan01 — second-screen instruments.
- [NOTacMap](https://github.com/Big-LouDE/NOTacMap) by Big-LouDE — a tactical map in the browser.
- [Evangelion UI](https://www.ff.bio/ui/evangelion) — instrument styling and emergency alerts.

Created by **ToxIgor** · *Vibecoded with care.*

---

# Nuclear Option Companion Noncommercial License 1.0

Copyright © 2026 ToxIgor

## Scope

This license covers the original code, documentation and artwork in Nuclear Option Companion (the Project) to the extent that ToxIgor holds the relevant rights. Third-party software, fonts, game content and other third-party materials remain subject to their respective terms. This license grants no rights to those materials.

## Permissions

You may use, study, copy, modify and share the Project and works derived from it for noncommercial purposes worldwide, free of charge, subject to the conditions below. You may keep personal changes private. You may include the Project in a free, noncommercial mod pack. These terms apply to the Project within that pack and do not extend to independent mods in it.

You may show the Project in publicly accessible videos, livestreams, reviews and tutorials, including those supported by ads. Showing it on screen does not require you to share source code. This exception does not allow you to charge for the Project or for access to its features. Game footage remains subject to the [Nuclear Option EULA](https://store.steampowered.com//eula/2168680_eula_0), including section 7.

## Conditions

1. Keep this license and the original copyright notice with every copy you distribute. In accompanying documentation and download listings, identify ToxIgor as the original author of Nuclear Option Companion and link to [the original project](https://github.com/toxigor/nuclear-option-companion). Retain applicable third-party notices, including the notice required by section 5.2 of the Nuclear Option EULA.
2. Identify modified versions as unofficial, state what you changed and credit your own contributions separately. Do not claim authorship of the original work or imply that ToxIgor endorses your version.
3. Distribute modified versions of the covered work under this license. When you share a modified version, provide its recipients with the complete corresponding source for the covered work, including your changes and build instructions, under these same terms. Include it with the distribution or provide a working link that remains available free of charge for as long as you distribute that version. Identify separately obtained dependencies. Do not include proprietary game files.
4. Do not sell, rent, sublicense for a fee or otherwise commercially exploit the Project or modified versions. Do not require a purchase, subscription, donation or other payment for access, including through a paid bundle, hosted service or early-access tier. The media exception above still applies.

## No warranty

The Project is provided “as is”, without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose and noninfringement. To the extent permitted by law, the authors and copyright holders are not liable for claims or damages arising from the Project or its use. Nothing in this license limits rights that applicable law does not allow the parties to restrict.
