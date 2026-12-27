"""Offline labels and scoring. Only run.py needs the application or network."""

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

DATASET = Path(__file__).with_name("ostep.jsonl")
STRESS = DATASET.with_name("stress.jsonl")
CORPUS_SHA256 = "37edb5cec5e353af191da237d9828d61dfadf8e381561c5508b00dac829d36b8"
K = 5


@dataclass(frozen=True)
class Case:
    id: str
    kind: str
    query: str
    answer: str
    evidence: list[list[str]]
    completed: list[str] | None = None
    focus: str | None = None

    def permits(self, key: str) -> bool:
        chapter = key.split(":")[0]
        return self.completed is None or (
            chapter in self.completed and (self.focus is None or self.focus == chapter)
        )

    @property
    def visible_evidence(self) -> list[list[str]]:
        return [[key for key in group if self.permits(key)] for group in self.evidence]

    @property
    def answerable(self) -> bool:
        return all(self.visible_evidence)


def load_cases(path: Path = DATASET) -> list[Case]:
    cases = [Case(**json.loads(line)) for line in path.read_text().splitlines()]
    if not cases or len({c.id for c in cases}) != len(cases):
        raise ValueError("Missing cases or duplicate case IDs")
    for c in cases:
        keys = [key for group in c.evidence for key in group]
        if not (c.id and c.query.strip() and c.answer.strip() and c.kind and c.evidence
                and all(c.evidence) and len(keys) == len(set(keys))):
            raise ValueError(f"Invalid gold label for {c.id}")
        if c.focus and c.completed is None:
            raise ValueError(f"Focus requires a reading scope for {c.id}")
    return cases


def validate_corpus(cases: list[Case], corpus: dict[str, str]) -> None:
    fingerprint = hashlib.sha256(json.dumps(corpus, sort_keys=True).encode()).hexdigest()
    if fingerprint != CORPUS_SHA256:
        raise ValueError(f"Index changed ({fingerprint}). Review the passage labels before scoring.")
    chapters = {key.split(":")[0] for key in corpus}
    for case in cases:
        for group in case.evidence:
            for key in group:
                if key not in corpus:
                    raise ValueError(f"{case.id} references unknown passage {key}")
        for slug in [*(case.completed or []), case.focus]:
            if slug is not None and slug not in chapters:
                raise ValueError(f"{case.id} references unknown chapter {slug}")
