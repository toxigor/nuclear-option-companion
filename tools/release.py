"""Local release pipeline. Only Publish can write to remote services."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import gzip
import urllib.parse
import urllib.error
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
TEAM, NAME = "ToxIgor", "NuclearOptionCompanion"
REPO = "toxigor/nuclear-option-companion"
ORIGIN = f"https://github.com/{REPO}.git"
SITE = "https://toxigor.github.io/nuclear-option-companion/"
TS = "https://thunderstore.io"
STORE = f"{TS}/c/nuclear-option/p/{TEAM}/{NAME}/"
API = f"{TS}/api/experimental/package/{TEAM}/{NAME}/"
DLL = f"plugins/{NAME}.dll"
LOCAL = ROOT / ".local"
TCLI = LOCAL / "tcli-0.2.4/tcli-0.2.4-win-x64/tcli.exe"
TCLI_HASH = "34d9fb6ec26ced80a092483ae6c55a1a2f5812fd09b3951bd2dfded5bc84f376"
GH = shutil.which("gh") or str(Path(os.environ.get("ProgramFiles", "")) / "GitHub CLI/gh.exe")
SEMVER = r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)"
IDENTITY = r"ToxIgor <(?:\d+\+)?toxigor@users\.noreply\.github\.com>"
CHANNEL = "Early Access"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def number(v):
    require(re.fullmatch(SEMVER, v, re.ASCII), "Expected a numeric major.minor.patch version")
    return tuple(map(int, v.split(".")))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    return Path(path).read_text(encoding="utf-8-sig")


def write(path, text):
    path.write_text(text, encoding="utf-8", newline="\n")


def save(path, data):
    tmp = path.with_suffix(".tmp")
    write(tmp, json.dumps(data, indent=2, sort_keys=True) + "\n")
    tmp.replace(path)


def command(*args, stdin=None, extra=None, stream=False):
    env = os.environ.copy()
    env.pop("TCLI_AUTH_TOKEN", None)
    env.update(extra or {})
    proc = subprocess.run(args, input=stdin, env=env, stdout=None if stream else subprocess.PIPE)
    require(proc.returncode == 0, f"{Path(args[0]).name} failed ({proc.returncode})")
    return proc.stdout if not stream else b""


def git(*args, **options):
    return command("git", *args, **options).decode("utf-8").strip()


def gh(*args):
    return command(GH, *args).decode("utf-8").strip()


def scan(label, data):
    # Never log the matching text. Include UTF-16 strings embedded in managed plugins.
    content = data.lower().replace(b"\0", b"")
    private = [b"github_" + b"pat_", b"-----begin " + b"private key", b"gitlab" + b".com/"]
    private += [b"@" + domain for domain in (b"outlook.com", b"gmail.com", b"yandex.ru", b"mail.ru")]
    deny = LOCAL / "release-deny.txt"
    if deny.exists():
        private += [line.strip().lower().encode() for line in read(deny).splitlines() if line.strip()]
    bad = any(s in content for s in private) or re.search(
        rb"[a-z]:[\\/](?:users|git|steam|program files)[\\/]|(?:tss_|ghp_|glpat-)[a-z0-9_-]{16,}|7656119[0-9]{10}", content)
    require(not bad, f"Sensitive content in {label}. Review locally.")


def check_sources(strict):
    require(Path(git("rev-parse", "--show-toplevel")).resolve() == ROOT, "Wrong repository root")
    require(git("remote", "get-url", "origin") == ORIGIN and
            git("remote", "get-url", "--push", "--all", "origin") == ORIGIN, "Unexpected GitHub origin")
    require(git("branch", "--show-current") == "main", "Use main")
    head = git("rev-parse", "HEAD")
    dirty = git("status", "--porcelain", "--untracked-files=all")
    if dirty:
        require(not strict, "Commit reviewed changes before preparing or publishing")
        print("Working tree changed. Preview only.")
    for role in ("AUTHOR", "COMMITTER"):
        require(re.fullmatch(IDENTITY + r" \d+ [+-]\d+", git("var", f"GIT_{role}_IDENT")), "Check Git name and noreply email")
    for line in git("log", "--format=%an <%ae>%n%cn <%ce>", head).splitlines():
        require(re.fullmatch(IDENTITY, line), "Unexpected Git author or committer")
    scan("commit messages", command("git", "log", "--format=%B", head))
    # Inspect intermediate commits as well as the tip of the public branch.
    for path in git("log", "--format=", "--name-only", head).splitlines():
        if path:
            scan("file name", path.encode())
            require(not re.search(r"(?i)(^|/)(kb|\.local|dist|node_modules|AGENTS\.md|\.env[^/]*)(/|$)|\.(dll|log|zip|pdb|pem|mp4)$", path),
                    "Private or binary file in Git history")
    scan("commit patches", command("git", "log", "--format=", "-p", "--no-ext-diff", head))
    for name in git("ls-files", "-z", "--cached", "--others", "--exclude-standard").rstrip("\0").split("\0"):
        path = Path(name)
        scan("file name", name.encode())
        require(path.is_file() and not path.is_symlink(), "Missing file or symlink in sources")
        scan("tracked source", path.read_bytes())
    return head


def metadata(version):
    number(version)
    m = json.loads(read("package/manifest.json"))
    require(m["version_number"] == version and m["name"] == NAME, "Check package/manifest.json and -Version")
    require(m["website_url"] in ("", SITE) and len(m["description"]) <= 250, "Invalid website or description")
    require(m["dependencies"] == ["BepInEx-BepInExPack-5.4.2305"], "Review dependency change")
    changes = read("CHANGELOG.md")
    entries = re.split(r"^## ", changes, flags=re.M)
    require(len(entries) > 1 and entries[1].splitlines()[0] == f"{version} · {CHANNEL}",
            "Add the matching release at the top of CHANGELOG.md")
    notes = entries[1].split("\n", 1)[1].strip()
    require(notes and not re.search(r"(?im)^\s*(TODO|TBD)\b", notes), "Write release notes first")
    base = read("package/README.md")
    license_text = read("LICENSE.md").strip()
    require(license_text and base.strip().endswith(license_text), "License missing or changed in package/README.md")
    notice = base[base.index("An independent"):base.index("**[Illustrated guide]")].strip()
    require(notice in read("README.md") and "Shockfront Studios Pty Ltd" in notice and
            "All rights reserved." in notice and "§5.2" in notice, "Check rights holder notice")
    for heading in ("Security and privacy", "Fair play", "Inspired by", "License and credits"):
        require("## " + heading in base, f"Missing {heading}")
    for path in ("THIRD_PARTY_NOTICES.md", "panel/THIRD_PARTY_NOTICES.txt"):
        require(Path(path).stat().st_size > 0, "Missing third-party notices")
    game = re.search(r"Windows · Nuclear Option ([\d.]+)\*\*", base)[1]
    intro = read("package/thunderstore.md").replace("{version}", version).replace("{game}", game)
    intro = intro.replace("{notice}", notice)
    body = base[base.index("Move the tab"):].replace("## License and credits",
        "## Feedback\n\n[Report a bug or suggest a feature](https://github.com/" + REPO +
        "/issues/new/choose) in English or Russian. Include game and mod versions. "
        "Remove names, addresses and paths from logs before posting.\n\n## License and credits")
    store_readme = intro.rstrip() + "\n\n" + body
    desc = read("package/thunderstore-description.txt").strip()
    require(0 < len(desc) <= 250 and "\n" not in desc and notice in store_readme, "Invalid store text")
    store_manifest = dict(m, website_url=SITE, description=desc)
    store_files = {"README.md": store_readme.encode(), "CHANGELOG.md": changes.encode(),
                   "manifest.json": (json.dumps(store_manifest, indent=2) + "\n").encode()}
    release_notes = (f"[Try the demo]({SITE}demo/) · [Thunderstore]({STORE}) · "
                     f"[Installation](https://github.com/{REPO}/blob/v{version}/README.md)\n\n"
                     f"{notice}\n\n{notes}\n")
    return store_files, release_notes


def names(version):
    return f"{NAME}-{version}.zip", f"{TEAM}-{NAME}-{version}.zip"


def unpack(data, store=False):
    expected = {"README.md", "manifest.json", "icon.png", DLL}
    if store:
        expected.add("CHANGELOG.md")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        require(len(z.namelist()) == len(expected) and set(z.namelist()) == expected, "Unexpected ZIP layout")
        files = {n: z.read(n) for n in expected}
    for n, value in files.items():
        scan(n, value)
    require(files["icon.png"].startswith(b"\x89PNG\r\n\x1a\n") and
            files["icon.png"][16:24] == b"\0\0\1\0\0\0\1\0", "Expected a 256x256 PNG")
    require(files[DLL].startswith(b"MZ"), "No plugin binary")
    return files


def pack_store(source, target, replacements):
    parts = unpack(source.read_bytes())
    for n in ("README.md", "manifest.json", "icon.png"):
        require(parts[n] == (Path("package") / n).read_bytes(), f"Stale GitHub file {n}")
    parts.update(replacements)
    with zipfile.ZipFile(target, "x", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n, data in sorted(parts.items()):
            z.writestr(n, data)
    require(unpack(target.read_bytes(), True) == parts, "Store ZIP mismatch")


def inventory(folder):
    result = {}
    for path in sorted(folder.rglob("*")):
        require(not path.is_symlink(), "No symlinks in release")
        if path.is_file():
            name = path.relative_to(folder).as_posix()
            data = path.read_bytes()
            scan(name, data)
            result[name] = sha(data)
    return result


def check_bundle(folder, version):
    gh_name, ts_name = names(version)
    originals = unpack((folder / gh_name).read_bytes())
    replacements, notes = metadata(version)
    for n in ("README.md", "manifest.json", "icon.png"):
        require(originals[n] == (Path("package") / n).read_bytes(), f"Stale GitHub file {n}")
    require(unpack((folder / ts_name).read_bytes(), True) == {**originals, **replacements},
            "Thunderstore package differs from GitHub or reviewed text")
    require(read(folder / "notes.md") == notes, "Release notes changed")
    site = folder / "pages"
    for name in ("index.html", ".nojekyll", "guide/index.html", "demo/index.html", "LICENSE.md",
                 "THIRD_PARTY_NOTICES.txt", "media/banner.png"):
        require((site / name).is_file(), f"Missing {name}")
    for path in re.findall(re.escape(SITE) + r"(media/[\w.-]+)", replacements["README.md"].decode()):
        require((site / path).is_file(), "Missing store screenshot")
    require("data-preview" in read(site / "demo/index.html"), "Demo missing")
    return inventory(folder)

def build(opts, version, head, target):
    require(not target.exists(), "Already prepared. Refusing to overwrite a flight candidate")
    for tag in git("tag", "--list", "v*").splitlines():
        if re.fullmatch(SEMVER, tag[1:]):
            require(number(tag[1:]) < number(version), "Version must exceed all local release tags")
    require(Path(opts.game, "NuclearOption_Data/Managed").is_dir(), "Check the game directory")
    require(Path("panel/node_modules").is_dir(), "Install the frozen panel dependencies first")
    replacements, notes = metadata(version)
    gh_name, ts_name = names(version)
    require(not Path("dist", gh_name).exists(), "Existing build ZIP. Review before rebuilding")
    command("node", "--test", "panel/tests/*.test.mjs", stream=True)
    ps = ["pwsh", "-NoProfile", "-File"]
    for test in ("-ChecksOnly", "-NetworkChecks"):
        command(*ps, "tools/probe.ps1", test, stream=True)
    args = ["-GameDir", opts.game, "-Profile", opts.profile, "-Pnpm", opts.pnpm]
    if opts.bepinex:
        args += ["-BepInExDir", opts.bepinex]
    command(*ps, "tools/build.ps1", *args, stream=True)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as work:
        stage = Path(work) / "candidate"
        files = stage / "files"
        files.mkdir(parents=True)
        shutil.copyfile(Path("dist", gh_name), files / gh_name)
        pack_store(files / gh_name, files / ts_name, replacements)
        write(files / "notes.md", notes)
        command("node", "tools/pages.mjs", str(files / "pages"), stream=True)
        require(check_sources(True) == head, "Sources changed during build")
        report = {"commit": head, "version": version, "sha256": check_bundle(files, version)}
        save(stage / "report.json", report)
        stage.rename(target)
    print("Ready for local testing:", (target / "files" / gh_name).relative_to(ROOT))


def candidate(target, version, head):
    report = json.loads(read(target / "report.json"))
    require(report == {"commit": head, "version": version, "sha256": check_bundle(target / "files", version)},
            "Candidate changed. Do not publish")
    return report


def download(url, optional=False):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "NuclearOptionCompanion-release"}),
                                    timeout=60) as response:
            return response.read()
    except urllib.error.HTTPError as exc:
        if optional and exc.code == 404:
            return None
        raise


def store_version(version):
    raw = download(API + version + "/", optional=True)
    if raw is None:
        return None
    obj = json.loads(raw)
    require(obj.get("is_active") and obj["full_name"] == f"{TEAM}-{NAME}-{version}", "Unexpected Thunderstore identity")
    require(obj["dependencies"] == json.loads(read("package/manifest.json"))["dependencies"],
            "Wrong store dependency")
    return obj


def store_url(version):
    return f"{TS}/package/download/{TEAM}/{NAME}/{version}/"


def github_url(version):
    return f"https://github.com/{REPO}/releases/download/v{version}/{names(version)[0]}"


def check_catalog(version):
    """Check the index used by Nuclear Option in the manager ecosystem schema."""
    def get_json(url):
        data = download(url)
        if data.startswith(b"\x1f\x8b"):
            data = gzip.decompress(data)
        return json.loads(data)
    chunks = get_json(STORE.split("/p/")[0] + "/api/v1/package-listing-index/")
    for chunk in chunks:
        url = urllib.parse.urlsplit(chunk)
        require(url.scheme == "https" and url.hostname in ("ccdn.thunderstore.io", "gcdn.thunderstore.io", "thunderstore.io"),
                "Unexpected Thunderstore index host")
        for package in get_json(chunk):
            if package["full_name"] != f"{TEAM}-{NAME}":
                continue
            for entry in package["versions"]:
                if entry["version_number"] == version:
                    require(entry["is_active"] and not package["is_deprecated"], "Inactive store version")
                    require(entry["dependencies"] == json.loads(read("package/manifest.json"))["dependencies"],
                            "Incorrect manager dependency")
                    print(f"Manager index ready: {entry['full_name']}")
                    return True
    print("PENDING: not yet in the manager index. Retry -CheckCatalog later. Do not upload again.")
    return False


def verify(version, report):
    github = download(github_url(version))
    store = download(store_url(version))
    a, b = unpack(github), unpack(store, True)
    require(a[DLL] == b[DLL] and a["icon.png"] == b["icon.png"], "Different plugin or icon")
    for source, data, name in zip((a, b), (github, store), names(version)):
        manifest = json.loads(source["manifest.json"])
        require(manifest["version_number"] == version and manifest["name"] == NAME, "Wrong manifest")
        if report:
            require(sha(data) == report["sha256"][name], f"Downloaded {name} differs")
        print(name, sha(data))
    require(store_version(version), "Store metadata not visible yet")
    page = download(STORE)
    require(f"{TEAM}/{NAME}/{version}/".encode() in page, "Store page not current yet")
    scan("public listing", page)
    for path in ("index.html", "guide/index.html", "demo/index.html"):
        html = download(SITE + path)
        require(b"<html" in html.lower(), "Missing Pages document")
        if report:
            require(sha(html) == report["sha256"]["pages/" + path], "Pages still updating. Retry -Verify later")
    require(b"media/banner.png" in page and b"Shockfront Studios" in page and
            b"Fair play" in page, "Check public README or missing rights notice")
    print("Verified both packages and public pages. No game or profile was opened.")
    return check_catalog(version)


def cli_path():
    require(TCLI.is_file() and sha(TCLI.read_bytes()) == TCLI_HASH, "Install the reviewed TCLI 0.2.4 Windows binary")
    return TCLI


def token_path():
    return Path(os.environ["LOCALAPPDATA"]) / "NuclearOptionCompanion/ToxIgor.dpapi"


def send_store(archive, version):
    exe = cli_path()
    config = f"""[config]
schemaVersion = "0.0.1"
[package]
namespace = "{TEAM}"
name = "{NAME}"
versionNumber = "{version}"
description = "Nuclear Option Companion"
websiteUrl = "{SITE}"
containsNsfwContent = false
[package.dependencies]
[build]
outdir = "build"
[publish]
communities = ["nuclear-option"]
[publish.categories]
nuclear-option = ["mods", "tools"]
"""
    with tempfile.TemporaryDirectory(dir=LOCAL) as d:
        path = Path(d) / "thunderstore.toml"
        write(path, config)
        # Decrypt only in this short-lived child. Never pass a credential on the command line.
        script = r"""
$ErrorActionPreference='Stop'
$secret=Get-Content -LiteralPath $env:COMPANION_KEY -Raw | ForEach-Object { ConvertTo-SecureString $_.Trim() }
try {
    $env:TCLI_AUTH_TOKEN=[Net.NetworkCredential]::new('', $secret).Password
    & $env:COMPANION_CLI publish --file $env:COMPANION_ZIP --config-path $env:COMPANION_TOML --repository https://thunderstore.io
    exit $LASTEXITCODE
} finally { $secret.Dispose() }
"""
        command("pwsh", "-NoProfile", "-NonInteractive", "-Command", script, stream=True,
                extra={"COMPANION_KEY": str(token_path()), "COMPANION_CLI": str(exe),
                       "COMPANION_ZIP": str(archive.resolve()), "COMPANION_TOML": str(path.resolve())})


def pages_commit(folder, version, parent):
    git("fetch", "--no-tags", "origin", "refs/heads/gh-pages")
    require(git("rev-parse", "FETCH_HEAD") == parent, "Pages moved. Retry")
    with tempfile.TemporaryDirectory(dir=LOCAL) as d:
        env = {"GIT_INDEX_FILE": str(Path(d).resolve() / "site.index")}
        git("read-tree", "--empty", extra=env)
        for path in sorted(folder.rglob("*")):
            if path.is_file():
                blob = git("hash-object", "-w", "--stdin", stdin=path.read_bytes())
                git("update-index", "--add", "--cacheinfo", "100644", blob,
                    path.relative_to(folder).as_posix(), extra=env)
        tree = git("write-tree", extra=env)
    return git("commit-tree", tree, "-p", parent, "-m", f"Publish Companion {version} demo and pilot guide")


def remote_refs():
    return {ref: oid for oid, ref in (line.split() for line in
            git("ls-remote", "--refs", "origin", "refs/heads/main", "refs/heads/gh-pages",
                "refs/tags/v*").splitlines())}


def releases():
    pages = json.loads(gh("api", f"repos/{REPO}/releases?per_page=100", "--paginate", "--slurp"))
    return [r for page in pages for r in page]


def release_asset(release, name, digest):
    assets = release["assets"]
    if not assets and release["draft"]:
        return False
    require(len(assets) == 1 and assets[0]["name"] == name and
            assets[0]["digest"] == "sha256:" + digest, "GitHub asset conflict. No overwrite")
    return True


def publish_github(folder, version, report):
    tag = "v" + version
    name = names(version)[0]
    title = f"Nuclear Option Companion {version} · {CHANNEL}"
    repo = ["--repo", REPO]
    def lookup():
        matches = [r for r in releases() if r["tag_name"] == tag]
        require(len(matches) <= 1, "Duplicate GitHub releases")
        if matches:
            r = matches[0]
            require(r["name"] == title and r["body"].replace("\r\n", "\n").strip() == read(folder / "notes.md").strip(),
                    "Existing release notes or title differ")
            return r
    release = lookup()
    if release is None:
        gh("release", "create", tag, *repo, "--verify-tag", "--draft", "--title", title,
           "--notes-file", str(folder / "notes.md"))
        release = lookup()
        require(release, "Draft not visible. Retry later")
    if not release_asset(release, name, report["sha256"][name]):
        gh("release", "upload", tag, str(folder / name), *repo)
        require(release_asset(lookup(), name, report["sha256"][name]), "Missing asset")
    if release["draft"]:
        gh("release", "edit", tag, *repo, "--draft=false", "--prerelease=false", "--latest")
    require(gh("api", f"repos/{REPO}/releases/latest", "--jq", ".tag_name") == tag, "Check GitHub Latest")

def publish(target, version, report, archive, retry_store=False):
    files, state_path = target / "files", target / "publish.json"
    head = report["commit"]
    gh_name, ts_name = names(version)
    tag = "v" + version
    ref = "refs/tags/" + tag
    main, pages = "refs/heads/main", "refs/heads/gh-pages"
    if archive:
        url = git("remote", "get-url", "--push", "--all", "archive")
        require(re.fullmatch(r"(?:git@gitlab\.com:|https://gitlab\.com/)[\w./-]+", url), "Check private archive remote")
    require(gh("api", "user", "--jq", ".login").lower() == TEAM.lower(), "Check GitHub account")
    refs = remote_refs()
    latest = json.loads(download(API))["latest"]["version_number"]
    existing = store_version(version)
    require(number(latest) <= number(version), "A newer store release exists")
    for key in refs:
        if key.startswith("refs/tags/v") and re.fullmatch(SEMVER, key[11:]):
            require(number(key[11:]) <= number(version), "A newer tag exists")
    binding = sha((target / "report.json").read_bytes())
    if git("tag", "--list", tag):
        require(git("rev-parse", "refs/tags/" + tag) == head, "Local tag mismatch")
    if state_path.exists():
        state = json.loads(read(state_path))
        require(state["binding"] == binding, "Different publication in progress")
    else:
        require(not existing and number(latest) < number(version) and ref not in refs and
                not any(r["tag_name"] == tag for r in releases()), "Version already used")
        state = {"binding": binding, "base": refs[main], "parent": refs[pages]}
    if existing:
        require(sha(download(store_url(version))) == report["sha256"][ts_name], "Thunderstore ZIP conflict")
    else:
        require(not state.get("submitted") or retry_store, "Upload already attempted. Wait for indexing and check the team page")
        cli_path()
        require(token_path().is_file(), "Run -ConfigureThunderstore before publishing")
    if ref not in refs:
        require(refs[main] == state["base"] and refs[pages] == state["parent"], "Remote branches changed")
        git("merge-base", "--is-ancestor", refs[main], head)
        if "site" not in state:
            state["site"] = pages_commit(files / "pages", version, refs[pages])
            save(state_path, state)
        git("push", "--atomic", "--no-follow-tags", "origin", f"{head}:{main}", f"{head}:{ref}", f"{state['site']}:{pages}", stream=True)
        refs = remote_refs()
    require(refs.get(ref) == refs[main] == head and refs[pages] == state["site"], "Remote ref conflict")
    if not git("tag", "--list", tag):
        git("tag", tag, head)
    require(git("rev-parse", "refs/tags/" + tag) == head, "Local tag mismatch")
    publish_github(files, version, report)
    require(sha(download(github_url(version))) == report["sha256"][gh_name], "GitHub download differs")
    if not existing:
        candidate(target, version, head)
        state["submitted"] = True
        save(state_path, state)
        send_store(files / ts_name, version)
    if archive:
        git("push", "--no-follow-tags", "archive", f"{head}:refs/heads/public-main", stream=True)
    state["verified"] = verify(version, report)
    save(state_path, state)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["Prepare", "Publish", "DryRun", "Verify", "CheckCatalog"])
    for arg in ("version", "game", "profile", "pnpm", "bepinex"):
        ap.add_argument("--" + arg)
    ap.add_argument("--archive", action="store_true")
    ap.add_argument("--retry-store", action="store_true")
    opts = ap.parse_args()
    require(opts.mode == "DryRun" or opts.version, "Supply an explicit version")
    os.chdir(ROOT)
    os.environ.pop("TCLI_AUTH_TOKEN", None)
    version = opts.version or json.loads(read("package/manifest.json"))["version_number"]
    number(version)
    target = ROOT / "dist/releases" / version
    if opts.mode == "CheckCatalog":
        check_catalog(version)
        return
    if opts.mode == "Verify":
        report = target / "report.json"
        verify(version, json.loads(read(report)) if report.exists() else None)
        return
    head = check_sources(opts.mode != "DryRun")
    if opts.mode == "DryRun":
        print("Planned ZIPs:", *names(version))
        print("TCLI:", "ready" if TCLI.is_file() and sha(TCLI.read_bytes()) == TCLI_HASH else "missing or unverified")
        print("Local credential:", "saved (not tested)" if token_path().is_file() else "not configured")
    if opts.mode == "Prepare":
        build(opts, version, head, target)
    if opts.mode == "DryRun" and not target.exists():
        for label, data in metadata(version)[0].items():
            scan(label, data)
        print("Preview only. No prepared files. No builds or network requests.")
        if git("tag", "--list", "v" + version):
            print("Existing tag. This version cannot be prepared again.")
    else:
        report = candidate(target, version, head)
        for name in names(version):
            print(name, report["sha256"][name])
        if opts.mode == "Publish":
            import msvcrt
            with (target / "publish.lock").open("a+b") as lock:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                publish(target, version, report, opts.archive, opts.retry_store)
    print(f"{version} at {head[:12]} -> {REPO} | gh-pages | {TEAM}-{NAME} (nuclear-option, mods, tools)")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as error:
        sys.exit(str(error))
