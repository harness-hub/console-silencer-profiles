import json
import subprocess
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[1]
CLI_ENTRYPOINT = REPO_ROOT / "dist/cli/index.js"
SAMPLE_LOG = REPO_ROOT / "fixtures/logs/sample-observed.log"


def run_cli(*args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        ["node", str(CLI_ENTRYPOINT), *args],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if check and result.returncode != 0:
        raise AssertionError(f"CLI failed for {args}: {result.stderr or result.stdout}")
    return result


def test_devtools_roundtrip(tmp_path: Path) -> None:
    generated_profile = tmp_path / "generated.json"
    devtools_file = tmp_path / "filters.txt"
    imported_profile_a = tmp_path / "roundtrip-a.json"
    imported_profile_b = tmp_path / "roundtrip-b.json"

    run_cli(
        "generate",
        "--input",
        str(SAMPLE_LOG),
        "--output",
        str(generated_profile),
        "--preset",
        "react",
        "--min-count",
        "2",
    )
    run_cli("export-devtools", "--profile", str(generated_profile), "--out", str(devtools_file))
    run_cli("import-devtools", "--input", str(devtools_file), "--name", "team-roundtrip", "--out", str(imported_profile_a))
    run_cli("import-devtools", "--input", str(devtools_file), "--name", "team-roundtrip", "--out", str(imported_profile_b))

    exported_text = devtools_file.read_text(encoding="utf-8")
    expression_lines = [line for line in exported_text.splitlines() if line and not line.startswith("#")]
    assert "# source: generated" in exported_text
    assert expression_lines
    assert expression_lines == sorted(expression_lines)
    assert all(line.startswith("/") for line in expression_lines)

    profile_a = json.loads(imported_profile_a.read_text(encoding="utf-8"))
    profile_b = json.loads(imported_profile_b.read_text(encoding="utf-8"))

    assert profile_a == profile_b
    assert profile_a["metadata"]["name"] == "team-roundtrip"
    assert profile_a["metadata"]["source"] == "generated"


def test_devtools_import_reports_bad_lines(tmp_path: Path) -> None:
    bad_input = tmp_path / "bad.txt"
    output_profile = tmp_path / "bad.json"
    bad_input.write_text("# name: bad\n/unterminated\n", encoding="utf-8")

    result = run_cli(
        "import-devtools",
        "--input",
        str(bad_input),
        "--name",
        "bad",
        "--out",
        str(output_profile),
        check=False,
    )

    assert result.returncode != 0
    assert "Failed to parse DevTools filter list" in result.stderr
    assert "Line 2" in result.stderr
    assert 'Missing closing "/" for regex literal' in result.stderr
