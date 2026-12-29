"""Regression tests for the public test bench. No external services required."""
import pytest
from api.bench import EXAMPLES_DIR, process
from app.simulator.sketch import Unsupported


@pytest.mark.parametrize("name,total,expected", [
    ("fan_buggy", 6, [34, 29]),
    ("fan_fixed", 6, []),
    ("temperature_controller_buggy", 9, [115, 107, 126]),
    ("temperature_controller", 9, []),
])
async def test_examples_and_patches(name, total, expected):
    source = (EXAMPLES_DIR / f"{name}.ino").read_text()
    run = (await process({"source_code": source}))["run"]
    assert run["total"] == total
    assert run["errored"] == 0
    assert run["failed"] == len(expected)
    assert all(r["trace"] and r["serial_log"] for r in run["results"])
    fixes = [r["failure_analysis"] for r in run["results"] if r["status"] == "FAIL"]
    assert [f["suspect_lines"][0] for f in fixes] == expected
    lines = source.splitlines()
    for fix in fixes:
        i = fix["suspect_lines"][0] - 1
        assert lines[i].strip() == fix["code_snippet"].strip()
        lines[i] = fix["suggested_fix"]
    patched = await process({"source_code": "\n".join(lines)})
    assert patched["run"]["passed"] == total


async def test_source_edits_affect_observations():
    source = (EXAMPLES_DIR / "fan_fixed.ino").read_text()
    source = source.replace("fanOn = true;", "fanOn = false;")
    result = await process({"source_code": source, "max_tests": 3})
    assert result["run"]["total"] == 3
    assert result["run"]["failed"] == 2


async def test_unsupported_code_does_not_report_a_pass():
    source = (EXAMPLES_DIR / "fan_fixed.ino").read_text()
    with pytest.raises(Unsupported):
        await process({"source_code": source.replace("delay(500);", "someLibraryCall();")})
    with pytest.raises(Unsupported):
        await process({"source_code": "void setup() {} void loop() {}"})
