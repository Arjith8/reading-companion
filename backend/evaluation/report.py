"""Score saved rankings and compare runs without model calls, a database or credentials."""

import argparse
import hashlib
import json
import math
from pathlib import Path
from statistics import mean, median

from evaluation.benchmark import CORPUS_SHA256, DATASET, K, Case, load_cases


def score(case: Case, ranked: list[str]) -> dict:
    if len(ranked) > K or len(set(ranked)) != len(ranked):
        raise ValueError(f"{case.id} has duplicate or excess results")
    metrics = {"leak": any(not case.permits(key) for key in ranked)}
    if not case.answerable:
        return metrics
    # A group is a fact. Overlapping passages supporting it only count once.
    ranks = [
        next((i for i, key in enumerate(ranked, 1) if key in group), None)
        for group in case.evidence
    ]
    first = min((r for r in ranks if r), default=None)
    metrics.update(
        hit1=first == 1, hit3=bool(first and first <= 3), hit5=bool(first),
        mrr=1 / first if first else 0, recall=sum(map(bool, ranks)) / len(ranks),
        complete=all(ranks),
    )
    return metrics


def evaluate(cases: list[Case], run: dict) -> dict:
    cfg = run["config"]
    if (cfg["dataset"] != hashlib.sha256(DATASET.read_bytes()).hexdigest()
            or cfg["corpus"] != CORPUS_SHA256 or cfg["k"] != K):
        raise ValueError("Dataset, corpus or cutoff differs from this benchmark")
    rows = {row["id"]: row for row in run["rows"]}
    if len(rows) != len(run["rows"]) or set(rows) != {case.id for case in cases}:
        raise ValueError("Expected exactly one result for every benchmark case")
    results = {}
    for case in cases:
        row = rows[case.id]
        if not math.isfinite(row["ms"]) or row["ms"] < 0:
            raise ValueError(f"Invalid timing for {case.id}")
        metrics = score(case, row["ranked"])
        metrics["ms"] = row["ms"]
        if case.completed is not None and cfg["gate"]:
            if type(row.get("permission_required")) is not bool:
                raise ValueError(f"Missing gate decision for {case.id}")
            metrics["gate_error"] = row["permission_required"] == case.answerable
        results[case.id] = metrics
    return results


def gate_errors(rows, group):
    if "gate_error" not in rows[group[0].id]:
        return "skipped"
    return f"{sum(rows[c.id]['gate_error'] for c in group)}/{len(group)}"


def retrieval_summary(name, group, rows):
    items = [rows[c.id] for c in group]
    times = sorted(item["ms"] for item in items)
    hits = [sum(item[key] for item in items) for key in ("hit1", "hit3", "hit5")]
    return (
        f"| {name} | {len(items)} | {hits[0]} | {hits[1]} | {hits[2]} "
        f"| {mean(item['mrr'] for item in items):.3f} "
        f"| {mean(item['recall'] for item in items):.1%} "
        f"| {sum(item['complete'] for item in items)} "
        f"| {median(times):.0f} | {times[math.ceil(len(times) * .95) - 1]:.0f} |"
    )


def report(cases: list[Case], runs: dict[str, dict]) -> str:
    book = [c for c in cases if c.completed is None]
    scoped = [c for c in cases if c.completed is not None]
    readable = [c for c in scoped if c.answerable]
    withheld = [c for c in scoped if not c.answerable]
    lines = ["# OSTEP retrieval results", ""]
    for title, group in [("Whole book", book), ("Completed chapters with sufficient evidence", readable)]:
        lines.extend([
            f"## {title}", "",
            "| Method | N | Hit@1 | Hit@3 | Hit@5 | MRR@5 | Recall@5 | All evidence@5 | p50 ms | p95 ms |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        ])
        for name, rows in runs.items():
            lines.append(retrieval_summary(name, group, rows))
        lines.append("")
    lines.extend([
        "## Reading history", "",
        "| Method | Cases with out-of-scope results | Permission missed | Unnecessary prompts |",
        "|---|---:|---:|---:|",
    ])
    for name, rows in runs.items():
        lines.append(f"| {name} | {sum(rows[c.id]['leak'] for c in scoped)}/{len(scoped)} "
                     f"| {gate_errors(rows, withheld)} | {gate_errors(rows, readable)} |")
    lines.extend(["", "## Whole-book performance by question type", "",
                  "| Type | Method | All evidence@5 | Missed all evidence |",
                  "|---|---|---:|---:|"])
    for kind in sorted({c.kind for c in book}):
        group = [c for c in book if c.kind == kind]
        for name, rows in runs.items():
            lines.append(f"| {kind} | {name} | {sum(rows[c.id]['complete'] for c in group)}/{len(group)} "
                         f"| {sum(not rows[c.id]['hit5'] for c in group)} |")
    baseline = next(iter(runs))
    lines.extend(["", f"## Whole-book changes in full evidence coverage compared with {baseline}", ""])
    for name, rows in list(runs.items())[1:]:
        for outcome, label in [(True, "Gained"), (False, "Lost")]:
            changed = [c.id for c in book if rows[c.id]["complete"] == outcome
                       and runs[baseline][c.id]["complete"] != outcome]
            lines.append(f"- **{name}** · {label} {len(changed)} · " + (", ".join(changed) or "none"))
    lines.extend(["", "## Cases to inspect", ""])
    for name, rows in runs.items():
        lines.extend([f"### {name}", ""])
        for label, selected in [
            ("No labeled passage in the top five", [c for c in cases if c.answerable and not rows[c.id]["hit5"]]),
            ("Partial evidence", [c for c in cases if c.answerable and 0 < rows[c.id]["recall"] < 1]),
            ("Scope violations", [c for c in scoped if rows[c.id]["leak"]]),
            ("Wrong permission decision", [c for c in scoped if rows[c.id].get("gate_error")]),
        ]:
            if selected:
                lines.append(f"- **{label}** · " + ", ".join(c.id for c in selected))
        lines.append("")
    return "\n".join(lines)


def inspect_case(case: Case, rows: dict[str, dict]) -> str:
    lines = [
        f"# {case.id}", "", case.query, "", f"Reference answer · {case.answer}",
        f"Completed chapters · {case.completed if case.completed is not None else 'whole book'}",
        f"Focus · {case.focus or 'any'}",
        f"Expected permission prompt · {not case.answerable}", "",
    ]
    for index, group in enumerate(case.evidence, 1):
        lines.append(f"- Evidence {index} · " + " or ".join(group))
    for name, row in rows.items():
        lines.extend(["", f"## {name}", "", f"Search · {row['search_text'] or 'skipped'}",
                      f"Gate requested permission · {row.get('permission_required', 'skipped')}", ""])
        for rank, key in enumerate(row["ranked"], 1):
            group = next((i for i, g in enumerate(case.evidence, 1) if key in g), None)
            label = f" · evidence {group}" if group else ""
            if not case.permits(key):
                label += " · OUT OF SCOPE"
            lines.append(f"{rank}. {key}{label}")
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="+", type=Path)
    parser.add_argument("--case", help="Inspect one case ID and its rankings")
    args = parser.parse_args()
    cases = load_cases()
    results = {}
    rankings = {}
    if args.case and args.case not in {c.id for c in cases}:
        parser.error("Unknown case ID")
    for path in args.runs:
        data = json.loads(path.read_text())
        name = data["config"]["algorithm"]
        if name in results:
            parser.error("Choose distinct algorithm names for the comparison")
        results[name] = evaluate(cases, data)
        if args.case:
            rankings[name] = next(row for row in data["rows"] if row["id"] == args.case)
    if args.case:
        print(inspect_case(next(c for c in cases if c.id == args.case), rankings))
    else:
        print(report(cases, results))
