"""Bounded Arduino subset for public deployments. Only interpret explicit AST
operations. No compiler, shell, includes, dynamic evaluation or host I/O."""
import json
import math
import operator
import re
import time

from pycparser import c_ast as c, c_parser

from app.simulator.base import ExecutionResult


class Unsupported(ValueError):
    pass


def parse_sketch(source):
    # Keep string literals and line numbers intact while removing comments.
    def clean(m):
        token = m[0]
        if token.startswith("/"):
            return " " + "\n" * token.count("\n")
        if token.startswith("Serial."):
            return token.replace(".", "_")
        return token
    text = re.sub(r'"(?:\\.|[^"\\])*"|//[^\n]*|/\*.*?\*/|\bSerial\.\w+', clean, source, flags=re.S)
    text = re.sub(r"(?m)^[ \t]*#include[ \t]+<Arduino.h>[ \t]*$", "", text)
    text = re.sub(r"(?m)^[ \t]*#define[ \t]+(\w+)[ \t]+(\d+|A\d+)[ \t]*$", r"const int \1 = \2;", text)
    types = "".join(f"typedef int {name};" for name in re.findall(r"\benum\s+(\w+)\s*\{", text))
    try:
        return c_parser.CParser().parse("typedef int bool;" + types + text)
    except c_parser.ParseError as exc:
        raise Unsupported(f"Check sketch syntax or use the local C++ runner. {str(exc)[:120]}") from exc


class Returned(Exception):
    pass


OPS = {"==": operator.eq, "!=": operator.ne, "<": operator.lt, ">": operator.gt,
       "<=": operator.le, ">=": operator.ge, "+": operator.add, "-": operator.sub,
       "*": operator.mul, "%": operator.mod, "/": operator.truediv}


class Board:
    def __init__(self, tree):
        self.budget = 30000
        self.ms = 0
        self.uart = ""
        self.pins = {}
        self.inputs = {}
        self.functions = {}
        self.globals = {"HIGH": 1, "LOW": 0, "true": 1, "false": 0,
                        "INPUT": 0, "OUTPUT": 1, "INPUT_PULLUP": 2,
                        **{f"A{i}": 14+i for i in range(8)}}
        self.scope = self.globals
        self.depth = 0
        for item in tree.ext:
            if isinstance(item, c.FuncDef):
                self.functions[item.decl.name] = item
            elif not isinstance(item, c.Typedef):
                self.visit(item)

    def call(self, name, args):
        if name in ("Serial_begin", "pinMode"):
            return
        if name in ("analogRead", "digitalRead"):
            return self.inputs.get(args[0], 0)
        if name in ("digitalWrite", "analogWrite"):
            key = str(int(args[0]))
            if len(self.pins) >= 32 and key not in self.pins:
                raise Unsupported("Too many pins")
            pin = self.pins.setdefault(key, dict(digital=0, writes=0, transitions=0))
            state = int(bool(args[1]))
            pin["writes"] += 1
            pin["transitions"] += int(state != pin["digital"])
            pin.update(digital=state, pwm=state * 255 if name == "digitalWrite" else int(args[1]))
            return
        if name in ("Serial_print", "Serial_println"):
            if args:
                value = args[0]
                if isinstance(value, float):
                    digits = min(8, max(0, int(args[1]))) if len(args) > 1 else 2
                    value = f"{value:.{digits}f}"
                self.uart += str(int(value) if isinstance(value, bool) else value)
            if name == "Serial_println":
                self.uart += "\n"
            if len(self.uart) > 4096:
                raise Unsupported("Serial output exceeds the hosted limit")
            return
        if name == "delay":
            self.ms += int(args[0])
            return
        if name == "millis":
            return self.ms
        if name == "log":
            return math.log(args[0])
        if name not in self.functions or self.depth >= 12:
            raise Unsupported(f"Missing or unsupported function: {name[:60]}")
        fn = self.functions[name]
        params = fn.decl.type.args
        previous = self.scope
        self.scope = dict(zip([p.name for p in params.params] if params else [], args))
        self.depth += 1
        try:
            self.visit(fn.body)
        except Returned as result:
            return result.args[0]
        finally:
            self.scope = previous
            self.depth -= 1

    def visit(self, node):
        self.budget -= 1
        if self.budget < 0:
            raise Unsupported("Sketch exceeds hosted instruction limit")
        value = self.evaluate(node)
        if isinstance(value, int) and value.bit_length() > 64:
            raise Unsupported("Integer out of range")
        return value

    def evaluate(self, node):
        if node is None:
            return
        if isinstance(node, c.Compound):
            for item in node.block_items or []:
                self.visit(item)
            return
        if isinstance(node, c.Decl):
            if isinstance(node.type, c.Enum):
                for i, entry in enumerate(node.type.values.enumerators):
                    self.scope[entry.name] = self.visit(entry.value) if entry.value else i
            elif isinstance(node.type, c.TypeDecl):
                self.scope[node.name] = self.visit(node.init) if node.init else 0
            else:
                raise Unsupported("Unsupported declaration")
            return
        if isinstance(node, c.Constant):
            if node.type == "string":
                return json.loads(node.value)
            return int(node.value, 0) if node.type == "int" else float(node.value.rstrip("fF"))
        if isinstance(node, c.ID):
            return self.scope[node.name] if node.name in self.scope else self.globals[node.name]
        if isinstance(node, c.Assignment) and node.op == "=" and isinstance(node.lvalue, c.ID):
            key = node.lvalue.name
            target = self.scope if key in self.scope else self.globals
            if key not in target:
                raise Unsupported("Assignment to undeclared variable")
            target[key] = self.visit(node.rvalue)
            return target[key]
        if isinstance(node, (c.If, c.TernaryOp)):
            return self.visit(node.iftrue if self.visit(node.cond) else node.iffalse)
        if isinstance(node, c.FuncCall) and isinstance(node.name, c.ID):
            return self.call(node.name.name, [self.visit(a) for a in node.args.exprs] if node.args else [])
        if isinstance(node, c.Cast):
            return (int if node.to_type.type.type.names == ["int"] else float)(self.visit(node.expr))
        if isinstance(node, c.Return):
            raise Returned(self.visit(node.expr))
        if isinstance(node, c.Switch):
            key = self.visit(node.cond)
            for case in node.stmt.block_items:
                if isinstance(case, c.Case) and self.visit(case.expr) == key:
                    for stmt in case.stmts:
                        self.visit(stmt)
                    return
            return
        if isinstance(node, c.UnaryOp) and node.op in ("-", "+", "!"):
            return {"-": operator.neg, "+": operator.pos, "!": operator.not_}[node.op](self.visit(node.expr))
        if isinstance(node, c.BinaryOp):
            left = self.visit(node.left)
            if node.op == "&&":
                return bool(left and self.visit(node.right))
            if node.op == "||":
                return bool(left or self.visit(node.right))
            right = self.visit(node.right)
            if not isinstance(left, (float, int)) or not isinstance(right, (float, int)):
                raise Unsupported("Expected numeric operands")
            if node.op == "/":
                if right == 0 and isinstance(left, float) and left > 0:
                    return math.inf  # open thermistor in the unguarded sketch
                if isinstance(left, int) and isinstance(right, int):
                    return int(left / right)
            return OPS[node.op](left, right)
        raise Unsupported(f"Unsupported Arduino statement at {node.coord}: {type(node).__name__}")

    def simulate(self, request):
        start = time.perf_counter()
        frames = []
        for tick in range(request.ticks):
            for event in request.events:
                if max(0, event.tick) == tick:
                    self.inputs[event.pin] = event.raw_value
            if tick == 0:
                self.call("setup", [])
                setup_uart = self.uart
            before = self.ms
            self.call("loop", [])
            frames.append(dict(t=tick, ms=before, pins={k: v.copy() for k, v in self.pins.items()}))
            if before == self.ms:
                self.ms += request.tick_ms
        return ExecutionResult(status="ok", uart=self.uart, setup_uart=setup_uart, pins=self.pins, timeline=frames,
                               ticks_executed=request.ticks, elapsed_ms=self.ms,
                               wall_ms=round((time.perf_counter()-start)*1000, 2),
                               backend="Virtual MCU", execution_mode="Arduino subset")
