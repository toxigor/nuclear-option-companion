# Nuclear Option Companion

![Flight lead · Nuclear Option Companion](docs/media/banner.png)

**English** · [Русский](README.ru.md)　|　[Try the demo](https://toxigor.github.io/nuclear-option-companion/demo/) · [Pilot guide](https://toxigor.github.io/nuclear-option-companion/guide/) · [Thunderstore](https://thunderstore.io/c/nuclear-option/p/ToxIgor/NuclearOptionCompanion/) · [Releases](https://github.com/toxigor/nuclear-option-companion/releases) · [Report an issue](https://github.com/toxigor/nuclear-option-companion/issues/new/choose)

Keep the mission map open while you fly. Put your instruments, weapons, countermeasures and damage display on a second monitor, or use a tablet on your home network. The panel runs in a browser. Only the gaming PC needs the mod.

**Early Access · Windows · Nuclear Option 0.35.4**

An independent, entirely fan-made mod by **ToxIgor** for [Nuclear Option](https://store.steampowered.com/app/2168680/). [Shockfront Studios](https://linktr.ee/shockfrontstudios) develops and publishes the game. ToxIgor has no affiliation with the studio.

> **Rights holder notice · [EULA §5.2](https://store.steampowered.com//eula/2168680_eula_0)**
>
> This project is an unofficial community modification and is not affiliated with, sponsored by, or endorsed by Shockfront Studios Pty Ltd. Original Nuclear Option assets, vehicle designs, audio, and code are Copyright Shockfront Studios Pty Ltd 2026. All rights reserved.
>
> Nuclear Option, the Nuclear Option logo, Shockfront Studios, the Shockfront Studios logo, and all associated logos, illustrations, images, names, vehicles, aircraft, locations, weapons, characters, and the distinctive likeness thereof, are either ® or ™, and/or © Shockfront Studios Pty Ltd, variably registered around the world. Developed and published by Shockfront Studios Pty Ltd. All other trademarks, logos, and copyrights are property of their respective owners.

## Try a flight

[Launch the interactive demo](https://toxigor.github.io/nuclear-option-companion/demo/). It uses simulated readings and a fictional map. No game or installation required. Choose **Salvo** to follow a launch, **Damage cycle** to see a hit progress through the airframe or **Shutdown** to watch the engines spool down.

| [Instruments](https://toxigor.github.io/nuclear-option-companion/demo/) | [Airframe damage](https://toxigor.github.io/nuclear-option-companion/demo/?demo=damage) |
| :--- | :--- |
| ![A moving attitude indicator with speed, vertical speed and altitude](docs/media/attitude.webp) | ![Damage spreading across a simulated aircraft](docs/media/damage.webp) |
| **Tactical map** · [Follow a salvo](https://toxigor.github.io/nuclear-option-companion/demo/?demo=salvo) | **Engines** · [Shutdown and restart](https://toxigor.github.io/nuclear-option-companion/demo/?demo=shutdown) |
| ![Moving tracks on a fictional training map](docs/media/salvo.webp) | ![Four engines winding down and restarting](docs/media/start.webp) |

[Full portrait panel](docs/media/normal.png) · [Helicopter damage](docs/media/rotor.png) · [Map and instruments during a salvo](docs/media/salvo.png)

## Install on the gaming PC

Use a legally acquired copy of Nuclear Option. Close the game and select your Nuclear Option profile in **Thunderstore Mod Manager**. If you previously imported the ZIP, disable the old copy before installing from the catalog.

**From the catalog.** Select **Install with App** on the [Thunderstore page](https://thunderstore.io/c/nuclear-option/p/ToxIgor/NuclearOptionCompanion/) or find **NuclearOptionCompanion** by **ToxIgor** in the manager. Accept the **BepInExPack** dependency if prompted.

**From a ZIP.** Install **BepInExPack 5.4.2305** first. Download the `NuclearOptionCompanion-*.zip` asset from [GitHub Releases](https://github.com/toxigor/nuclear-option-companion/releases) and select it in **Settings → Import local mod** without extracting it. The *Source code* archives contain only source files. Local imports require manual dependency installation and updates.

**Start flying.** Enable a single copy of Companion, launch the game with **Modded** and open [http://127.0.0.1:8788/](http://127.0.0.1:8788/) on the gaming PC. Your profile may retain a custom port or LAN settings from an earlier install. Find the current address next to **Companion ready** in `BepInEx/LogOutput.log`.

**WAITING** in the menu is normal. Enter an aircraft to see **LIVE**. A cold cockpit can stay on **STANDBY** until engine start.

Move the tab to the other screen and press **F11** or the fullscreen button. **Display** controls colour and scale. **Metric / Aviation** switches units. A dash means a measurement is unavailable. See the [illustrated guide](https://toxigor.github.io/nuclear-option-companion/guide/) for each instrument and warning.

## Use a phone, tablet or another computer

**LAN is off by default.** Turn it on only on a trusted network. Anyone who can connect can read the map and telemetry. There is no password or encryption. Never forward this port to the internet.

The mod runs on Windows. We tested the browser panel over LAN from Android and macOS.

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

## Feedback and license

[Issues](https://github.com/toxigor/nuclear-option-companion/issues) are welcome in English or Russian. Suggestions carry no guarantee of implementation. We are not accepting pull requests at this stage. [Changelog](CHANGELOG.md) · [Build notes](BUILDING.md)

[Noncommercial license](LICENSE.md) · Free to use, modify and redistribute under the stated terms, with credit and source for shared modifications. No paid access. Provided as is. Third-party rights remain with their respective owners. See [third-party notices](THIRD_PARTY_NOTICES.md) and **Display → Third-party licenses**.

## Inspired by

- [GlassPanel](https://github.com/patrickryan01/no-glass-panel) by patrickryan01 — second-screen instruments.
- [NOTacMap](https://github.com/Big-LouDE/NOTacMap) by Big-LouDE — a tactical map in the browser.
- [Evangelion UI](https://www.ff.bio/ui/evangelion) — instrument styling and emergency alerts.

Created by **ToxIgor** · *Vibecoded with care.*
