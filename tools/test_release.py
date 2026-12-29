"""Offline release tests. Use disposable Git repositories and synthetic plugin bytes."""
import argparse
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import release as r


class Pipeline(unittest.TestCase):
    version = "9.8.7"

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        base = Path(temp.name)
        source = r.ROOT
        root = base / "source"
        root.mkdir()
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(root)
        self.addCleanup(patch.stopall)
        patch.multiple(r, ROOT=root, LOCAL=root / ".local", ORIGIN=str(base / "remote")).start()
        # No system hooks, external URLs, credentials, or persistent Git configuration.
        patch.dict(os.environ, {"GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1",
                                "GIT_ALLOW_PROTOCOL": "file", "GIT_TERMINAL_PROMPT": "0"}).start()
        self.fetch = patch.object(r, "download", side_effect=AssertionError("unexpected network")).start()
        self.github = patch.object(r, "gh", side_effect=AssertionError("unexpected gh")).start()
        self.run_cli = r.send_store
        self.store = patch.object(r, "send_store", side_effect=AssertionError("unexpected upload")).start()
        r.LOCAL.mkdir()
        shutil.copytree(source / "package", "package")
        for path in ("LICENSE.md", "README.md", "THIRD_PARTY_NOTICES.md", ".gitignore"):
            shutil.copyfile(source / path, path)
        Path("panel/node_modules").mkdir(parents=True)
        shutil.copyfile(source / "panel/THIRD_PARTY_NOTICES.txt", "panel/THIRD_PARTY_NOTICES.txt")
        r.write(Path("CHANGELOG.md"), f"## {self.version} · Early Access\n\nFlight test fixture.\n")
        manifest = Path("package/manifest.json")
        m = json.loads(r.read(manifest))
        m["version_number"] = self.version
        r.save(manifest, m)
        self.dest = root / "dist/releases" / self.version
        self.files = self.dest / "files"
        self.ghfile, self.tsfile = r.names(self.version)
        r.git("init", "-q", "-b", "main")
        r.git("config", "user.name", "ToxIgor")
        r.git("config", "user.email", "123+toxigor@users.noreply.github.com")
        r.git("config", "core.autocrlf", "false")
        r.git("add", ".")
        r.git("commit", "-qm", "Fixture")
        r.git("init", "-q", "--bare", r.ORIGIN)
        r.git("remote", "add", "origin", r.ORIGIN)
        r.git("push", "-q", "origin", "main", "HEAD:refs/heads/gh-pages")
        self.head = r.check_sources(True)
        self.builds = 0

    def prepare(self):
        real = r.command
        def fake(*args, **kwargs):
            if args[0] == "git":
                return real(*args, **kwargs)
            if "tools/build.ps1" in args:
                self.builds += 1
                Path("dist").mkdir()
                with zipfile.ZipFile(Path("dist") / self.ghfile, "x") as z:
                    for n in ("README.md", "icon.png", "manifest.json"):
                        z.write(Path("package") / n, n)
                    z.writestr(r.DLL, b"MZ" + bytes(24))
            if "tools/pages.mjs" in args:
                site = Path(args[-1])
                for path in ("index.html", "guide/index.html", "demo/index.html", ".nojekyll",
                             "LICENSE.md", "THIRD_PARTY_NOTICES.txt"):
                    (site / path).parent.mkdir(parents=True, exist_ok=True)
                    r.write(site / path, "<html data-preview></html>")
                (site / "media").mkdir()
                for image in (Path(__file__).resolve().parents[1] / "docs/media").iterdir():
                    r.write(site / "media" / image.name, "test")
        opts = argparse.Namespace(game=".local", profile="Default", pnpm="pnpm", bepinex=None)
        Path(".local/NuclearOption_Data/Managed").mkdir(parents=True, exist_ok=True)
        with patch.object(r, "command", side_effect=fake):
            r.build(opts, self.version, self.head, self.dest)
        return r.candidate(self.dest, self.version, self.head)

    def test_build_once_and_lock(self):
        report = self.prepare()
        self.assertIn(self.tsfile, report["sha256"])
        with self.assertRaisesRegex(ValueError, "Already prepared"):
            self.prepare()
        self.assertEqual(self.builds, 1)
        with self.assertRaisesRegex(ValueError, "Candidate changed"):
            r.candidate(self.dest, self.version, "different")
        (self.files / "pages/index.html").write_text("modified")
        with self.assertRaisesRegex(ValueError, "Candidate changed"):
            r.candidate(self.dest, self.version, self.head)

    def test_previous_version_and_privacy(self):
        r.git("tag", "v" + self.version)
        with self.assertRaisesRegex(ValueError, "local release tags"):
            self.prepare()
        r.write(r.LOCAL / "release-deny.txt", "old-login")
        with self.assertRaisesRegex(ValueError, "Sensitive"):
            r.scan("test", "OLD-LOGIN".encode("utf-16le"))
        r.write(Path("unexpected.md"), "dirty")
        with self.assertRaisesRegex(ValueError, "Commit reviewed"):
            r.check_sources(True)

    def test_extra_zip_file(self):
        self.prepare()
        with zipfile.ZipFile(self.files / self.tsfile, "a") as z:
            z.writestr("secret.txt", "no")
        with self.assertRaisesRegex(ValueError, "ZIP layout"):
            r.candidate(self.dest, self.version, self.head)

    @unittest.skipUnless(os.name == "nt", "Windows DPAPI integration")
    def test_isolated_cli_with_dummy_secret(self):
        # Simulate the CLI with a local script. Do not access real credentials.
        key = r.LOCAL / "NuclearOptionCompanion/ToxIgor.dpapi"
        stub = r.LOCAL / "fake.ps1"
        # Test the actual 5.1 entry point without reading or overwriting a user's token.
        r.command("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", """
$ErrorActionPreference='Stop'
$env:LOCALAPPDATA=(Resolve-Path .local).Path
function Read-Host([string]$Prompt, [switch]$AsSecureString) {
    if (!$AsSecureString) { throw 'Expected a masked prompt' }
    ConvertTo-SecureString 'fixture' -AsPlainText -Force
}
& $env:ENTRYPOINT -ConfigureThunderstore
""", extra={"ENTRYPOINT": str(Path(__file__).resolve().with_name("release.ps1")),
            "PSMODULEPATH": str(Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/Modules")})
        self.assertNotIn("fixture", r.read(key))
        r.write(stub, """
if ($env:TCLI_AUTH_TOKEN -ne 'fixture') { exit 1 }
if ($args[0] -ne 'publish' -or $args[1] -ne '--file' -or $args[2] -ne $env:COMPANION_ZIP) { exit 2 }
if ($args -contains 'fixture') { exit 3 }
if ((Get-Content $env:COMPANION_TOML -Raw) -notmatch 'nuclear-option') { exit 4 }
Set-Content .local/called 'ok'
exit 0
""")
        with patch.object(r, "cli_path", return_value=stub), patch.object(r, "token_path", return_value=key):
            self.run_cli(Path("dummy.zip"), self.version)
        self.assertEqual(r.read(r.LOCAL / "called").strip(), "ok")

    def test_manager_wait_and_refresh(self):
        entry = {"full_name": f"{r.TEAM}-{r.NAME}", "is_deprecated": False, "versions": [{
            "version_number": self.version, "is_active": True, "full_name": "fixture",
            "dependencies": json.loads(r.read("package/manifest.json"))["dependencies"]}]}
        index = b'["https://ccdn.thunderstore.io/fixture"]'
        self.fetch.side_effect = [index, b"[]", index, r.gzip.compress(json.dumps([entry]).encode())]
        self.assertFalse(r.check_catalog(self.version))
        self.assertTrue(r.check_catalog(self.version))

    def test_github_draft_resume(self):
        report = self.prepare()
        asset = {"name": self.ghfile, "digest": "sha256:" + report["sha256"][self.ghfile]}
        draft = {"draft": True, "name": f"Nuclear Option Companion {self.version} · Early Access",
                 "tag_name": "v" + self.version, "body": r.read(self.files / "notes.md"), "assets": []}
        self.github.side_effect = ["[[]]", "", json.dumps([[draft]]), "",
                                   json.dumps([[dict(draft, assets=[asset])]]), "", draft["tag_name"]]
        r.publish_github(self.files, self.version, report)
        verbs = [c.args[1] for c in self.github.call_args_list if c.args[0] == "release"]
        self.assertEqual(verbs, ["create", "upload", "edit"])
        self.github.side_effect = [json.dumps([[dict(draft, assets=[asset])]]), "", draft["tag_name"]]
        r.publish_github(self.files, self.version, report)
        with self.assertRaisesRegex(ValueError, "asset conflict"):
            r.release_asset(dict(draft, assets=[asset]), self.ghfile, "different")

    def test_atomic_local_push_and_timeout(self):
        report = self.prepare()
        self.github.side_effect = None
        self.github.return_value = "toxigor"
        def fetch(url, optional=False):
            if url == r.API:
                return b'{"latest":{"version_number":"0.8.0"}}'
            if url == r.github_url(self.version):
                return (self.files / self.ghfile).read_bytes()
            if url == r.store_url(self.version):
                return (self.files / self.tsfile).read_bytes()
            raise AssertionError(url)
        self.fetch.side_effect = fetch
        self.store.side_effect = TimeoutError("ambiguous result")
        with (patch.object(r, "cli_path"), patch.object(r, "token_path", return_value=Path("README.md")),
              patch.object(r, "store_version", side_effect=[None, None, {"is_active": True}]),
              patch.object(r, "releases", return_value=[]), patch.object(r, "publish_github"),
              patch.object(r, "verify", return_value=True)):
            with self.assertRaises(TimeoutError):
                r.publish(self.dest, self.version, report, False)
            refs = r.remote_refs()
            self.assertEqual(refs["refs/tags/v" + self.version], self.head)
            self.assertNotEqual(refs["refs/heads/gh-pages"], self.head)
            with self.assertRaisesRegex(ValueError, "already attempted"):
                r.publish(self.dest, self.version, report, False)
            r.publish(self.dest, self.version, report, False)
            self.store.assert_called_once()
        self.assertTrue(json.loads(r.read(self.dest / "publish.json"))["verified"])


if __name__ == "__main__":
    unittest.main()
