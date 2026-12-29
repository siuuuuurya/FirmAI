"""Stateless HTTP entry point. Only the four bundled examples are cacheable."""
import asyncio
from dataclasses import asdict
from datetime import datetime, timezone
from hashlib import sha256
from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import sys
from time import perf_counter
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.analyzers.firmware_analyzer import analyze_source
from app.core.config import EXAMPLES_DIR
from app.failure_analyzer.root_cause import AIFailureAnalyzer
from app.simulator.evaluator import TestEvaluator
from app.simulator.manager import SimulatorManager
from app.simulator.sketch import Board, Unsupported, parse_sketch
from app.test_generator.generator import TestGenerator


def now():
    return datetime.now(timezone.utc).isoformat()


def uid():
    return uuid4().hex


async def process(data, example=False):
    start = perf_counter()
    filename = str(data.get("filename", "sketch.ino"))[:128]
    source = data.get("source_code")
    if not isinstance(source, str) or not source.strip() or len(source.encode()) > 24000:
        raise Unsupported("Provide a non-empty Arduino sketch up to 24 KB.")
    digest = sha256(source.encode()).hexdigest()
    firmware_id = sha256((filename + digest).encode()).hexdigest()
    firmware = dict(id=firmware_id, filename=filename, source_code=source, size_bytes=len(source.encode()),
                    sha256=digest, origin="example" if example else "upload", language="Arduino",
                    created_at=now(), notes="", analysis_count=1, suite_count=0, run_count=0)
    analysis = dict(analyze_source(source, filename), id=uid(), firmware_id=firmware_id, created_at=now())
    payload = dict(firmware=firmware, analysis=analysis)
    if data.get("action") == "analyze":
        return payload
    limit = min(15, max(1, int(data.get("max_tests", 15))))
    suite = await TestGenerator().generate(source=source, filename=filename, analysis=analysis,
                                           max_tests=limit, use_llm=False)
    if not suite.tests:
        raise Unsupported("No testable inputs found. Try a controller preset with a sensor, named thresholds and GPIO outputs.")
    cases = [dict(case, id=uid(), order_index=i) for i, case in enumerate(suite.tests)]
    firmware["suite_count"] = 1
    payload["suite"] = dict(id=uid(), firmware_id=firmware_id, analysis_id=analysis["id"],
                            name=suite.name, strategy_notes=suite.strategy_notes, coverage_notes=suite.coverage_notes,
                            generator_engine=suite.engine, generator_model=suite.model, generation_ms=suite.generation_ms,
                            created_at=now(), cases=cases)
    if data.get("action") == "generate":
        return payload
    tree = parse_sketch(source)
    signals = analysis["signal_map"]
    manager = SimulatorManager()
    evaluator = TestEvaluator()
    debugger = AIFailureAnalyzer()
    results = []
    run_id = uid()
    for case in cases:
        request = manager.compile_request(case, signals)
        observation = Board(tree).simulate(request)
        verdict = evaluator.evaluate(case, observation, signals)
        result = dict(case, **verdict, run_id=run_id, case_id=case["id"], duration_ms=observation.wall_ms)
        result["id"] = uid()
        if result["status"] != "PASS":
            diag = await debugger.analyze(source, result, filename, case, use_llm=False)
            result["failure_analysis"] = dict(asdict(diag), id=uid(), run_id=run_id,
                                               result_id=result["id"], created_at=now())
        results.append(result)
    passed = sum(r["status"] == "PASS" for r in results)
    failed = sum(r["status"] == "FAIL" for r in results)
    firmware["run_count"] = 1
    payload["run"] = dict(id=run_id, firmware_id=firmware_id, firmware_filename=filename,
                          suite_id=payload["suite"]["id"], simulator_backend="Virtual MCU",
                          execution_mode="Arduino subset", status="completed", stage="complete",
                          progress=100, total=len(cases), passed=passed, failed=failed,
                          errored=len(cases)-passed-failed, skipped=0, pass_rate=round(passed*100/len(cases), 1),
                          created_at=now(), finished_at=now(), duration_ms=round((perf_counter()-start)*1000, 2),
                          is_demo=example, build_log="", error_message="", results=results)
    return payload


async def examples():
    return [await process(dict(filename=name, source_code=(EXAMPLES_DIR/name).read_text()), True)
            for name in ("fan_buggy.ino", "fan_fixed.ino", "temperature_controller_buggy.ino", "temperature_controller.ino")]


class handler(BaseHTTPRequestHandler):
    def respond(self, status, payload, cache=False):
        body = json.dumps(payload, allow_nan=False).encode()
        if len(body) > 1500000:
            return self.respond(413, {"detail": "Result too large. Reduce the sketch or test count."})
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "public, s-maxage=3600" if cache else "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.respond(200, asyncio.run(examples()), cache=True)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 60000:
                raise Unsupported("Sketch request too large or empty.")
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise Unsupported("Expected a firmware object.")
            self.respond(200, asyncio.run(process(data)))
        except Unsupported as exc:
            self.respond(422, {"detail": str(exc)})
        except (ValueError, TypeError, LookupError, ArithmeticError, RecursionError, AttributeError):
            self.respond(422, {"detail": "Unsupported sketch. Try the local C++ runner for advanced Arduino code."})


if __name__ == "__main__":
    from http.server import ThreadingHTTPServer
    ThreadingHTTPServer(("127.0.0.1", 8000), handler).serve_forever()
