"""Offline checks for the gold labels, reading scopes and saved ranking format."""

import json
from dataclasses import replace
from unittest import TestCase
from unittest.mock import Mock

from evaluation.benchmark import DATASET, STRESS, Case, load_cases
from evaluation.report import evaluate, regressions, score
from evaluation.run import retrieve
from query_service.query_service import QueryService


class RankingTests(TestCase):
    def setUp(self):
        self.case = Case("example", "multi", "Compare A and B", "Both facts",
                         [["a:1", "a:2"], ["b:3"]])

    def test_duplicate_evidence_does_not_inflate_recall(self):
        metrics = score(self.case, ["c:1", "a:2", "a:1"])
        self.assertFalse(metrics["hit1"])
        self.assertTrue(metrics["hit3"])
        self.assertEqual(metrics["mrr"], 0.5)
        self.assertEqual(metrics["recall"], 0.5)
        self.assertFalse(metrics["complete"])
        self.assertTrue(score(self.case, ["b:3", "a:1"])["complete"])
        self.assertEqual(score(self.case, [])["mrr"], 0)
        with self.assertRaises(ValueError):
            score(self.case, ["a:1", "a:1"])

    def test_first_relevant_passage_at_cutoff(self):
        metrics = score(self.case, ["c:1", "c:2", "c:3", "c:4", "b:3"])
        self.assertFalse(metrics["hit3"])
        self.assertTrue(metrics["hit5"])
        self.assertEqual(metrics["mrr"], 0.2)

    def test_missing_one_fact_requires_permission_and_leak_is_counted(self):
        for case in [replace(self.case, completed=["a"]),
                     replace(self.case, completed=["a", "b"], focus="a")]:
            self.assertFalse(case.answerable)
            self.assertEqual(score(case, ["a:1"]), {"leak": False, "visible_complete": True})
            self.assertFalse(score(case, [])["visible_complete"])
            self.assertTrue(score(case, ["a:1", "b:3"])["leak"])
            self.assertEqual(score(case, ["b:3"]), {"leak": True, "visible_complete": False})

    def test_empty_history_and_unread_focus_skip_search(self):
        search, judge = Mock(), Mock()
        for case in [replace(self.case, completed=[]), replace(self.case, completed=["a"], focus="b")]:
            row = retrieve(case, search, judge)
            self.assertTrue(row["permission_required"])
            self.assertEqual(row["ranked"], [])
        search.assert_not_called()
        judge.request.assert_not_called()

    def test_dense_control_preserves_filters_and_skips_only_rewrite(self):
        rephraser, search = Mock(), Mock()
        service = QueryService(rephraser, search)
        service.run("original", chapter_slug="a", allowed_chapters=["a"], rewrite=False)
        rephraser.rephrase.assert_not_called()
        search.search.assert_called_once_with(
            query="original", top_k=5, part=None, chapter_slug="a", allowed_chapters=["a"]
        )
        service.run("original")
        rephraser.rephrase.assert_called_once_with("original")


class FrozenBenchmarkTests(TestCase):
    def test_saved_rankings_can_be_replayed(self):
        cases = load_cases()
        self.assertEqual(sum(c.completed is None for c in cases), 45)
        self.assertEqual(sum(not c.answerable for c in cases), 8)
        for method in ("production", "dense", "bm25"):
            run = json.loads((DATASET.parent / "runs" / f"{method}.json").read_text())
            rows = evaluate(cases, run)
            self.assertFalse(any(row["leak"] for row in rows.values()))
            self.assertTrue(rows["withheld-ticket-lock"]["gate_error"])

    def test_mismatched_or_partial_runs_are_rejected(self):
        cases = load_cases()
        run = json.loads((DATASET.parent / "runs" / "production.json").read_text())
        run["rows"].pop()
        with self.assertRaisesRegex(ValueError, "exactly one"):
            evaluate(cases, run)
        run["config"]["corpus"] = "changed"
        with self.assertRaisesRegex(ValueError, "corpus"):
            evaluate(cases, run)


class StressTests(TestCase):
    def setUp(self):
        self.cases = load_cases(STRESS)
        self.run_data = json.loads((STRESS.parent / "runs/hybrid-stress.json").read_text())
        self.rows = evaluate(self.cases, self.run_data, STRESS)

    def test_stress_runs_are_complete_and_bound_to_their_own_labels(self):
        self.assertEqual(len(self.cases), 118)
        self.assertEqual(sum(case.answerable for case in self.cases), 97)
        self.assertEqual(sum(len(case.evidence) == 3 for case in self.cases), 4)
        self.assertEqual(sum(case.completed is not None for case in self.cases), 42)
        with self.assertRaisesRegex(ValueError, "Dataset"):
            evaluate(self.cases, self.run_data)
        keyword = json.loads((STRESS.parent / "runs/bm25-stress.json").read_text())
        for rows in [self.rows, evaluate(self.cases, keyword, STRESS)]:
            self.assertFalse(any(item["leak"] for item in rows.values()))
            self.assertEqual(regressions(self.cases, rows, rows), [])

    def test_scope_changes_preserve_the_question_and_evidence(self):
        cases = {case.id: case for case in self.cases}
        for case in self.cases:
            if case.kind in {"partial", "both"}:
                parent = cases["pair-" + case.id.split("-", 1)[1]]
                self.assertEqual(case.query, parent.query)
                self.assertEqual(case.evidence, parent.evidence)
                self.assertEqual(case.answerable, case.kind == "both" or len(set(case.completed)) == 1)
            if case.kind == "decoy":
                focus = cases["focus-" + case.id.split("-", 1)[1]]
                self.assertEqual(case.query, focus.query)
                self.assertTrue(focus.answerable)
                self.assertFalse(case.answerable)

    def test_comparison_catches_lost_evidence_and_out_of_scope_results(self):
        candidate = dict(self.rows)
        for case in self.cases:
            if case.kind == "noisy":
                candidate[case.id] = score(case, [])
            if case.kind == "partial" and not case.answerable:
                candidate[case.id] = score(case, [])
            if case.kind == "decoy":
                candidate[case.id] = score(case, [case.evidence[0][0]])
        failures = regressions(self.cases, self.rows, candidate)
        self.assertTrue(any("noisy complete" in line for line in failures))
        self.assertTrue(any("noisy hit3" in line for line in failures))
        self.assertTrue(any("Allowed evidence" in line for line in failures))
        self.assertEqual(sum("outside reading scope" in line for line in failures), 8)

    def test_skipped_search_must_have_no_query_or_passages(self):
        self.run_data["rows"][-1]["search_text"] = "unexpected search"
        with self.assertRaisesRegex(ValueError, "skipped"):
            evaluate(self.cases, self.run_data, STRESS)

    def test_partial_regression_matters_even_if_neither_run_finds_all_three_facts(self):
        case = next(c for c in self.cases if c.kind == "triple")
        a, b, _ = case.evidence
        baseline = {case.id: score(case, [a[0], b[0]])}
        candidate = {case.id: score(case, [a[0]])}
        failures = regressions([case], baseline, candidate)
        self.assertEqual(len(failures), 1)
        self.assertIn("triple recall", failures[0])
