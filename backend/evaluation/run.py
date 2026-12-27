"""Run the reader's retrieval pipeline against a frozen, read-only book index."""

import argparse
import hashlib
import json
import os
from functools import partial
from pathlib import Path
from time import perf_counter

from evaluation.benchmark import CORPUS_SHA256, DATASET, STRESS, K, Case, load_cases, validate_corpus
from query_service.lexical import BM25, snapshot
from routers import chat
from vector_store.qdrant_store import QdrantStore


def passage_id(result) -> str:
    return f"{result.chapter_slug}:{result.chunk_index}"


def retriever(mode: str, store: QdrantStore, corpus: dict[str, dict]):
    if mode == "bm25":
        return BM25(corpus).run
    service = chat.get_query_service(store)
    return partial(service.run, rewrite=mode == "production", hybrid=mode == "hybrid")


def retrieve(case: Case, search, judge=None) -> dict:
    body = chat.ChatRequest(
        query=case.query, full_book=case.completed is None,
        completed_chapters=case.completed or [], chapter_slug=case.focus,
    )
    started = perf_counter()
    results = []
    search_text = None
    if not chat.empty_scope(body):
        response = search(
            query=body.query, top_k=K, allowed_chapters=case.completed,
            chapter_slug=case.focus,
        )
        results = response.results
        search_text = response.rephrased_query
    row = {
        "id": case.id, "search_text": search_text,
        "ranked": [passage_id(item) for item in results],
        "scores": [round(item.score, 6) for item in results],
        "ms": round((perf_counter() - started) * 1000, 2),
    }
    if judge and case.completed is not None:
        # Measure the same evidence check used before the first answer token.
        visible = [item for item in results if case.permits(passage_id(item))]
        row["permission_required"] = not visible or not chat._supported(
            judge, case.query, chat._build_context(visible)
        )
    return row


def run(mode: str, path: Path, gate: bool, resume: bool, dataset: Path = DATASET):
    cases = load_cases(dataset)
    store = QdrantStore(ensure=False)
    try:
        corpus = snapshot(store)
        validate_corpus(cases, {key: row["content"] for key, row in corpus.items()})
        search = retriever(mode, store, corpus)
        judge = chat.get_chat_llm() if gate else None
        gate_name = chat._CHAT_MODEL
        if os.getenv("SARVAM_GATE", "prism") == "prism":
            gate_name = "sarvam-prism+" + gate_name
        config = {
            "algorithm": mode, "k": K, "dataset": hashlib.sha256(dataset.read_bytes()).hexdigest(),
            "corpus": CORPUS_SHA256, "passages": len(corpus),
            "embedding": chat._EMBED_MODEL if mode != "bm25" else None,
            "rewrite": chat._REPHRASE_MODEL if mode == "production" else None,
            "gate": gate_name if gate else None,
        }
        rows = []
        if resume and path.exists():
            previous = json.loads(path.read_text())
            if {key: previous["config"].get(key) for key in config} != config:
                raise ValueError("Only resume the same algorithm, dataset, corpus and model settings")
            config = previous["config"]
            rows = previous["rows"]
            if [r["id"] for r in rows] != [c.id for c in cases[:len(rows)]]:
                raise ValueError("Invalid checkpoint order")
        path.parent.mkdir(parents=True, exist_ok=True)
        print(f"{len(corpus)} passages verified. {mode} starting at {len(rows)}/{len(cases)}", flush=True)
        for case in cases[len(rows):]:
            row = retrieve(case, search, judge)
            if any(key not in corpus for key in row["ranked"]):
                raise ValueError(f"Unknown passage in {case.id}")
            rows.append(row)
            temp = path.with_suffix(path.suffix + ".tmp")
            temp.write_text(json.dumps({"config": config, "rows": rows}, indent=2) + "\n")
            temp.replace(path)
            print(f"{len(rows)}/{len(cases)} {case.id} {row['ms']:.0f} ms", flush=True)
    finally:
        store.client.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["production", "dense", "bm25", "hybrid"])
    parser.add_argument("output", type=Path)
    parser.add_argument("--gate", action="store_true", help="Also test the chat evidence decision on scoped queries")
    parser.add_argument("--resume", action="store_true", help="Continue a partial run with identical settings")
    parser.add_argument("--stress", action="store_true", help="Use the separate retrieval stress suite")
    args = parser.parse_args()
    dataset = STRESS if args.stress else DATASET
    if args.output.exists() and not args.resume:
        parser.error("Use a new output path or --resume")
    run(args.mode, args.output, args.gate, args.resume, dataset)
