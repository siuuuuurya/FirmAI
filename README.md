# FirmAI

[Open the live firmware test bench](https://firmai-tau.vercel.app) · [Browse the example sketches](backend/app/firmware/examples)

FirmAI tests embedded control logic against simulated sensor readings. It extracts pin assignments and thresholds, generates boundary and fault cases, and compares the resulting GPIO states and serial output with expected behavior.

## Try the demo

1. Select **Run demo** to test the cooling fan. Look for the failure at exactly 30 °C and the missed open circuit at ADC 1023.
2. Select **Inspect failures** to see each assertion, the suspect source line and a proposed change.
3. Choose **Test patched copy**. FirmAI creates a separate sketch, regenerates the checks and shows the new results. The original run remains in the dashboard.
4. Open **Visual bench** to replay captured output or **Reports** to download an HTML audit or JSON results.

The overview starts with four example runs. Select a bar in the duration chart to open a specific test. Filter the run list by status or search for a firmware name. Press Ctrl+K or ⌘K to jump to another view or run. These are the expected results with the complete deterministic suites.

| Sketch | Passing checks | What the suite catches |
| --- | ---: | --- |
| fan_buggy.ino | 4 / 6 | Incorrect threshold comparison and missing open-circuit detection |
| fan_fixed.ino | 6 / 6 | Reference fan controller |
| temperature_controller_buggy.ino | 6 / 9 | Delayed cooling, late alarm and simultaneous heating and cooling |
| temperature_controller.ino | 9 / 9 | Reference temperature controller |

## Hosted and local execution

The Vercel deployment uses a stateless Python function in [api/bench.py](api/bench.py). It parses the sketch with pycparser and runs a bounded Arduino subset. It supports the sample controllers, simple functions, comparisons, arithmetic, conditionals, pin reads and writes, and serial output. It does not compile uploads, call an LLM or run Wokwi. General C++, external libraries and arbitrary loops require a different execution environment.

The generator is designed for thermal controllers with named thresholds, sensor inputs, identifiable outputs and numbered requirements in comments. Review the generated expectations before relying on a result. The interactive playground is a simplified fan model. Replay shows the recorded test output.

**Privacy** — The hosted service receives sketch source for processing. Requests are limited to 24,000 bytes of source. The browser retains up to 24 recent entries in tab storage. Use the local workflow with external AI disabled for private firmware.

## Local development

Use Python 3.12, Node 22.12 or newer, npm and a C++17 compiler. The native simulator executes compiled code on your machine. Only run trusted sketches and keep the local API on loopback.

```bash
python3 -m venv backend/venv
backend/venv/bin/python -m pip install -r backend/requirements.txt
npm ci --prefix frontend
./run_dev.sh
```

Open the [dashboard](http://localhost:5173) or [FastAPI documentation](http://localhost:8000/docs). For optional model-assisted generation and diagnosis, configure a local environment file using [.env.sample](.env.sample). AI-enabled requests can send firmware and results to the configured provider.

### Command line

```bash
./run_pipeline.sh fan_buggy.ino
./run_orchestrator.sh fan_buggy.ino
./run_orchestrator.sh fan_fixed.ino
```

The pipeline runs analysis, generation, simulation, evaluation and reporting. The separate orchestrator writes a test plan, a Wokwi diagram and a Markdown report to the orchestrator output directory. See the [Wokwi template](backend/data/wokwi_template/fan_controller/README.md) for hardware simulator setup.

### Verify changes

```bash
backend/venv/bin/python -m pytest -q
npm run build --prefix frontend
```

To test the hosted configuration locally, run the following commands in separate terminals from the repository root with the development servers stopped.

```bash
backend/venv/bin/python api/bench.py
VITE_HOSTED=1 npm run dev --prefix frontend
```

## Deployment

Import this repository at its root on Vercel. [vercel.json](vercel.json) builds the React interface and packages the Python endpoint using the root requirements file. No credentials or database are needed for this version. Keep environment files, native binaries and local test data out of deployments.
