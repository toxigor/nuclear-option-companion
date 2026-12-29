# Build from source

The prebuilt release ZIP is all a player needs. For development, use Windows x64, PowerShell 7, Node.js 24, pnpm 11 and the .NET Framework 4.x C# compiler installed with Windows. The isolated transport checks also need the .NET 8 runtime. Run commands from the repository root.

## Panel and checks

```powershell
pnpm --dir panel install --frozen-lockfile --ignore-scripts
pnpm --dir panel run test
.\tools\probe.ps1 -ChecksOnly
.\tools\probe.ps1 -NetworkChecks
node tools/pages.mjs
```

The checks use local fixtures. Open `dist/pages/index.html` for the static site or `dist/pages/demo/index.html` for the simulated panel. The sibling file `dist/Companion-network-preview.html` simulates settings without opening ports. Only the contents of `dist/pages/` belong in a Pages deployment. The script does not deploy anything. It does not need game files.

## Mod

Install a licensed copy of Nuclear Option and BepInExPack 5.4.2305 in your Thunderstore Mod Manager profile. Set the environment variable `NUCLEAR_OPTION_DIR` to the game directory containing `NuclearOption_Data`. The script reads local references from the game and the profile. Keep these dependencies out of the repository and release archive.

```powershell
.\tools\build.ps1 -GameDir $env:NUCLEAR_OPTION_DIR -Profile Default
```

For a custom location, pass `-BepInExDir` pointing at the profile’s BepInEx directory. The version comes from `package/manifest.json`. The ZIP in `dist/` contains the package README, icon, manifest and Companion plugin with embedded panel assets. Building does not install the mod or modify your profile. Preserve the notices in the README and panel when redistributing.

## Maintainer release workflow

Start `tools/release.ps1` from the GitHub checkout in Windows PowerShell 5.1 or PowerShell 7. The token prompt works directly in either shell. Preparation and publication launch PowerShell 7.2+ (`pwsh.exe`) as a child process. If the build tools are missing from PATH, list their trusted absolute directories in `.local/release-paths.txt`, one per line. These paths apply only during the command. Requires Python 3.11 or newer on PATH, Git, the build dependencies above, authenticated GitHub CLI and the official [Thunderstore CLI](https://github.com/thunderstore-io/thunderstore-cli/wiki). Forks must review the hard-coded publisher, origin and account checks before adapting these scripts.

### One-time setup

- The release script checks the Windows x64 executable from [TCLI 0.2.4](https://github.com/thunderstore-io/thunderstore-cli/releases/tag/0.2.4). Extract its Windows ZIP under `.local/tcli-0.2.4/` preserving the top-level folder. The expected executable is `.local/tcli-0.2.4/tcli-0.2.4-win-x64/tcli.exe`. Review the pinned hash before upgrading.
- Use a dedicated service account in the ToxIgor team. Run `.\tools\release.ps1 -ConfigureThunderstore` in a private PowerShell window and paste the token at the hidden prompt. Windows DPAPI encrypts the token for your user account outside the repository. The uploader receives it through its process environment. Never commit or share the token.
- For extra privacy checks, put sensitive text to reject in `.local/release-deny.txt`, one string per line. Review the diff manually as well. Pattern checks cannot catch every identifier.
- Optionally configure a local Git remote named `archive` pointing at the private GitLab repository. Only an explicit `-Archive` on publication pushes the source commit to `public-main` without force.

### Prepare, test, publish

First review the demo. After approval, set the agreed version in `package/manifest.json`, add a matching section such as `## 0.8.1 · Early Access` at the top of `CHANGELOG.md` and commit the reviewed changes on main. Update the store introduction and description in `package/thunderstore.md` and `package/thunderstore-description.txt` as needed. The template shares the rights notice, configuration instructions, credits and license with the GitHub package.

```powershell
python -B tools/test_release.py
.\tools\release.ps1 -DryRun
.\tools\release.ps1 -Prepare -Version 0.8.1
.\tools\release.ps1 -DryRun -Version 0.8.1
```

Dry runs are offline. Before preparation they check sources and metadata. Afterwards they also verify the release snapshot. Preparation runs the panel and C# checks, builds the plugin once, packages both channels and generates a fresh Pages tree. The game path defaults to `NUCLEAR_OPTION_DIR`, then Steam discovery. Build overrides include `-GameDir`, `-Profile`, `-BepInExDir` and `-Pnpm`.

Review `dist/releases/0.8.1/report.json` and the adjacent `files/` folder. Test the GitHub ZIP from that folder in a clean profile with BepInEx installed and only one enabled copy of Companion. Check the demo, telemetry, map and LAN in game. Do not edit the approved files or report. The script refuses an existing build ZIP or candidate instead of rebuilding it.

After explicit approval for publication, run the following command.

```powershell
.\tools\release.ps1 -Publish -Version 0.8.1
```

Publishing requires a clean checkout at the prepared commit. It pushes main, the tag and gh-pages together, checks a GitHub draft and asset digest, publishes as Latest with Early Access in the title and sends the prepared store ZIP via TCLI. This is a real public release. There is no automatic trigger on push.

### Verification and recovery

```powershell
.\tools\release.ps1 -Verify -Version 0.8.1
.\tools\release.ps1 -CheckCatalog -Version 0.8.1
```

Verification downloads both current ZIPs and checks the public pages. With the report available it compares the downloads and main HTML documents to their prepared hashes. Downloads may count towards the store statistics. The catalog-only check reads the Nuclear Option package index without downloading the mod. A pending index can lag the website. Wait and repeat that check instead of uploading again.

Keep the snapshot and `publish.json` when recovering. Repeat the same Publish command after a partial failure. Matching steps are reused and conflicting releases stop the run. After a store timeout, inspect the team and public listing first. Only if the previous attempt definitely failed and the version is absent, use `-Publish -Version 0.8.1 -RetryStore`. If only the website or catalog is still updating, use Verify or CheckCatalog. Never replace a published version.
