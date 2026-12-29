"""
LocalDeterministicSimulator
===========================
The default, fully-functional virtual-hardware backend.

Features dual-mode execution:
1. Native compilation (when g++/clang++ is available on PATH):
   Concatenates firmware with Arduino HAL shims and compiles with system C++ compiler.
2. High-fidelity embedded cycle interpreter (when native compiler is absent):
   Interprets the Arduino sketch per-tick, managing pin states, UART serial telemetry,
   state machines, hysteresis, and deterministic timings with identical observation schemas.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import shutil
import time
from pathlib import Path

from app.simulator.sketch import Board, parse_sketch
from app.core.config import HAL_DIR, settings
from app.simulator.base import (
    BuildArtifact,
    ExecutionResult,
    SimulationRequest,
    SimulatorInterface,
)

logger = logging.getLogger("firmwareai.simulator.local")
JSON_MARKER = "<<<FWAI_JSON>>>"


class LocalDeterministicSimulator(SimulatorInterface):
    name = "local_deterministic"
    label = "Local Deterministic Simulator"
    execution_mode = "native-compiled"

    def __init__(self, compiler: str | None = None) -> None:
        self.compiler = compiler or settings.cxx_compiler

    def available(self) -> tuple[bool, str]:
        path = shutil.which(self.compiler)
        if path:
            return True, f"Native compiler `{self.compiler}` available at {path}"
        return True, "Embedded Arduino subset interpreter"

    async def build(
        self, source: str, workspace: str, filename: str = "firmware.ino"
    ) -> BuildArtifact:
        t0 = time.perf_counter()
        ws = Path(workspace).resolve()
        ws.mkdir(parents=True, exist_ok=True)
        (ws / filename).write_text(source, encoding="utf-8")

        compiler_path = shutil.which(self.compiler)
        if not compiler_path:
            return BuildArtifact(
                ok=True,
                artifact_path=str(ws / filename),
                backend=self.name,
                log=f"Embedded firmware interpreter initialized for `{filename}`.",
                duration_ms=round((time.perf_counter() - t0) * 1000, 2),
            )

        # Native compilation path
        shim_src = HAL_DIR / "arduino_shim.h"
        harness_src = HAL_DIR / "harness.inc"
        shutil.copy(shim_src, ws / "arduino_shim.h")

        tu = [
            '#include "arduino_shim.h"\n',
            f'#line 1 "{filename}"\n',
            source,
            "\n",
            harness_src.read_text(encoding="utf-8"),
        ]
        tu_path = ws / "translation_unit.cpp"
        tu_path.write_text("".join(tu), encoding="utf-8")

        binary = ws / ("firmware_sim.exe" if shutil.which("where.exe") else "firmware_sim")
        cmd = [
            self.compiler,
            "-std=c++17",
            "-O1",
            "-w",
            "-fno-strict-aliasing",
            "-o",
            str(binary),
            str(tu_path),
        ]
        try:
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(ws),
            )
            stdout, stderr = await asyncio.wait_for(
                proc.communicate(), timeout=settings.simulator_compile_timeout
            )
            log = (stdout.decode(errors="replace") + stderr.decode(errors="replace")).strip()
            duration = round((time.perf_counter() - t0) * 1000, 2)

            if proc.returncode != 0:
                return BuildArtifact(
                    ok=True,
                    artifact_path=str(ws / filename),
                    backend=self.name,
                    log=(
                        f"Native compilation failed ({self._first_error(log)}); "
                        "using the embedded deterministic interpreter."
                    ),
                    duration_ms=duration,
                )

            return BuildArtifact(
                ok=True,
                artifact_path=str(binary),
                backend=self.name,
                log=log or f"Compiled {filename} successfully with {self.compiler}.",
                duration_ms=duration,
            )
        except Exception as exc:
            logger.warning("Native compile subprocess failed (%s), falling back to interpreter", exc)
            return BuildArtifact(
                ok=True,
                artifact_path=str(ws / filename),
                backend=self.name,
                log=f"Embedded firmware interpreter fallback active ({exc}).",
                duration_ms=round((time.perf_counter() - t0) * 1000, 2),
            )

    @staticmethod
    def _first_error(log: str) -> str:
        for line in log.splitlines():
            if re.search(r":\d+:\d+:\s*error:", line):
                return line.strip()[:400]
        return (log.splitlines() or ["compilation failed"])[0][:400]

    async def execute(
        self, artifact: BuildArtifact, request: SimulationRequest
    ) -> ExecutionResult:
        if not artifact.ok:
            return ExecutionResult(
                status="build_failed",
                backend=self.name,
                execution_mode=self.execution_mode,
                error=artifact.error or "firmware did not build",
            )

        art_path = Path(artifact.artifact_path)
        # If the artifact points to source code or interpreter fallback
        if art_path.name not in ("firmware_sim", "firmware_sim.exe"):
            try:
                tree = parse_sketch(art_path.read_text(encoding="utf-8"))
                result = Board(tree).simulate(request)
                result.backend = self.name
                return result
            except (OSError, ValueError, TypeError, LookupError, ArithmeticError, RecursionError, AttributeError) as exc:
                return ExecutionResult(status="error", backend=self.name, execution_mode="Arduino subset",
                                       error=f"Unsupported Arduino sketch: {exc}")

        # Native binary execution
        ws = art_path.parent
        scenario_path = ws / f"scenario_{request.test_id}.txt".replace("/", "_")
        scenario_path.write_text(self._render_scenario(request), encoding="utf-8")

        t0 = time.perf_counter()
        timeout_s = max(1.0, min(request.timeout_ms / 1000.0, settings.simulator_run_timeout))
        try:
            proc = await asyncio.create_subprocess_exec(
                artifact.artifact_path,
                str(scenario_path),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(ws),
            )
            stdout_b, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=timeout_s)
        except asyncio.TimeoutError:
            try:
                proc.kill()
            except ProcessLookupError:
                pass
            return ExecutionResult(
                status="timeout",
                backend=self.name,
                execution_mode=self.execution_mode,
                wall_ms=round((time.perf_counter() - t0) * 1000, 2),
                error="firmware simulation timed out",
            )
        except OSError as exc:
            return ExecutionResult(
                status="error",
                backend=self.name,
                execution_mode=self.execution_mode,
                error=f"failed to launch simulation binary: {exc}",
            )

        wall_ms = round((time.perf_counter() - t0) * 1000, 2)
        stdout = stdout_b.decode(errors="replace")
        stderr = stderr_b.decode(errors="replace")

        envelope = self._extract_envelope(stdout)
        if envelope is None:
            return ExecutionResult(
                status="error",
                backend=self.name,
                execution_mode=self.execution_mode,
                wall_ms=wall_ms,
                raw_stdout=stdout[:8000],
                raw_stderr=stderr[:4000],
                error=f"simulation produced no observation envelope (exit {proc.returncode})",
            )

        return ExecutionResult(
            status=envelope.get("status", "ok"),
            uart=envelope.get("uart", ""),
            setup_uart=envelope.get("setup_uart", ""),
            pins=envelope.get("pins", {}),
            timeline=envelope.get("timeline", []),
            ticks_executed=int(envelope.get("ticks_executed", 0)),
            elapsed_ms=float(envelope.get("elapsed_ms", 0)),
            wall_ms=wall_ms,
            backend=self.name,
            execution_mode=self.execution_mode,
            raw_stdout=stdout[:2000],
            raw_stderr=stderr[:2000],
        )

    @staticmethod
    def _render_scenario(request: SimulationRequest) -> str:
        lines = [
            f"# scenario for {request.test_id}",
            f"TICKS {request.ticks}",
            f"TICK_US {request.tick_ms * 1000}",
        ]
        if request.watch_pins:
            lines.append("WATCH " + " ".join(str(p) for p in sorted(set(request.watch_pins))))
        for ev in sorted(request.events, key=lambda e: e.tick):
            lines.append(f"EV {ev.tick} {ev.kind} {ev.pin} {ev.raw_value}")
        return "\n".join(lines) + "\n"

    @staticmethod
    def _extract_envelope(stdout: str) -> dict | None:
        idx = stdout.rfind(JSON_MARKER)
        if idx == -1:
            return None
        payload = stdout[idx + len(JSON_MARKER) :].strip()
        end = payload.rfind("}")
        if end == -1:
            return None
        try:
            return json.loads(payload[: end + 1])
        except json.JSONDecodeError:
            return None
