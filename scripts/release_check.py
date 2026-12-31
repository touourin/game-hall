"""Validate the frontend, community plugins and enabled engines. Run --image inside the final image."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path


def plugins(root: Path, *, image: bool):
    from backend.app.games.plugins import validate_game_plugins

    community = root / "game-hall-community-games"
    entries = json.loads((community / "registry.json").read_text())["plugins"]
    expected = sorted(p["id"] for p in entries if p["status"] != "disabled")
    loaded = sorted(p.manifest["id"] for p in validate_game_plugins(community))
    if not expected or expected != loaded:
        raise RuntimeError("Missing community games")
    assets = root / "frontend/dist/assets"
    if not (root / "frontend/dist/index.html").is_file() or not any(assets.glob("*.js")):
        raise RuntimeError("Missing frontend")
    if not image:
        source = (root / "frontend/src/generated/communityGameModules.ts").read_text()
        if sorted(re.findall(r'^\s+"id": "(plugin-[a-z0-9-]+)"', source, re.M)) != expected:
            raise RuntimeError("Client plugin registry differs from server")
    else:
        from backend.app.ai.douzero_models import require_model_paths
        if os.environ["ENABLE_DOUZERO_AI"] == "1":
            require_model_paths(os.environ["DOUZERO_MODEL_DIR"])
        for engine, files, args, data in (
            ("KATAGO", ("KATAGO_MODEL_PATH", "KATAGO_CONFIG_PATH"), ["version"], b""),
            ("PIKAFISH", ("PIKAFISH_EVAL_FILE",), [], b"quit\n"),
        ):
            if os.environ[f"ENABLE_{engine}_AI"] != "1":
                continue
            if not all(Path(os.environ[name]).stat().st_size for name in files):
                raise RuntimeError("Missing AI asset")
            subprocess.run([os.environ[engine + "_PATH"], *args], input=data, check=True,
                           stdout=sys.stderr, timeout=10)
        for roster in community.glob("*/backend/roster.json"):
            for bot in json.loads(roster.read_text()):
                if not os.access(roster.parent / "bin/linux" / bot, os.X_OK):
                    raise RuntimeError("Incomplete native roster")
    return expected


if __name__ == "__main__":
    root = Path.cwd()
    sys.path.insert(0, str(root))
    migration = subprocess.check_output([sys.executable, "-m", "alembic", "-c", "backend/alembic.ini", "heads"], text=True)
    if not re.fullmatch(r"\w+ \(head\)\s*", migration):
        raise RuntimeError("Expected exactly one migration head")
    print(json.dumps({"migration": migration.split()[0], "plugins": plugins(root, image="--image" in sys.argv)}))
