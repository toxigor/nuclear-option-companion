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
