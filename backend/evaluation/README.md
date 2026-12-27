# OSTEP retrieval benchmark

Run `make eval` from the repository root to replay all four saved rankings offline. The report lists first-hit counts, evidence coverage, latency, scope violations, permission decisions, and the cases each method gained or lost against the first run.

## Retrieval stress suite

Run `make eval-stress` from the root to compare the [keyword](runs/bm25-stress.json) and [hybrid](runs/hybrid-stress.json) rankings offline. The [118 stress cases](stress.jsonl) use the existing passage labels with new wording, combinations and scopes. They are development probes derived from the original topics. Repeated questions under different permissions are intentional.

| Query | Cases | BM25 all evidence in top five | Hybrid all evidence in top five |
|---|---:|---:|---:|
| Reworded whole-book questions | 45 | 30 | 35 |
| Typos, abbreviations and speech-like spelling | 15 | 15 | 15 |
| Two-part whole-book questions | 12 | 3 | 6 |
| Three-part whole-book questions | 4 | 0 | 0 |
| Answerable reading histories | 21 | 13 | 15 |
| **All answerable cases** | **97** | **61** | **71** |

Hybrid found at least one labeled passage in 90 of 97 answerable cases. Each three-part question retrieved some evidence, but only 5 of 12 required facts were present across those four questions. Compared with the earlier whole-book run, six rewordings lost complete coverage and three gained it. These labels may miss alternative supporting text. Inspect the returned passages before treating an unlabeled result as irrelevant.

Both methods stayed within scope on all 42 restricted cases. The 12 paired questions repeat with both chapters available and again with focus restricted to the first chapter. Eleven lose one required fact. Both methods retrieved the permitted fact in all eleven. The file flush and rename question is a control: both facts are in the same chapter even after narrowing the focus. Eight other questions alternate between the correct chapter and a distractor. Empty history and unread focus skip search entirely. The 21 insufficient histories are excluded from answerable counts. These runs measured retrieval only. Permission decisions and answer generation were skipped.

### Checking a change

The offline backend suite runs the actual BM25, in-memory Qdrant, fusion and clause selection code against a small fixture with fixed query vectors. It covers 576 combinations of wording, result limit, chapter history, focus and book part. It also checks repeated changes of permission on a single service. Replaying saved rankings only exercises scoring. To measure a changed search implementation, create a fresh run with the configured services.

```sh
# From backend/ with the existing index and root .env
uv run --env-file ../.env python -m evaluation.run hybrid /tmp/reader-stress.json --stress
python3 -m evaluation.report --stress --case triple-fork+exec+join evaluation/runs/hybrid-stress.json
# From the repository root
cd ..
make eval-stress CANDIDATE=/tmp/reader-stress.json
```

The comparison exits nonzero for a scope violation, a search on a blocked history, reduced coverage of the accessible facts on partial questions, or a net drop in Hit@3, Recall@5 or complete evidence@5 within an answerable question type. Review individual changes too, especially for small groups. Pass `--resume` to continue an interrupted run. Both the question file and the 810-passage corpus must match their saved fingerprints.

## Reader search

The reader now searches the original question with dense embeddings and BM25. Both apply the selected chapter, part and completion history before ranking. Reciprocal rank fusion combines the first 15 from each search. For compound questions with two or three explicit interrogative clauses, the reader reserves a share of the five results for each clause. Restart the server after replacing the book index so the cached lexical index refreshes.

The [hybrid run](runs/hybrid.json) found all required evidence in the first five results for 38 of 45 whole-book questions and 8 of 8 answerable reading histories. The rewrite baseline got 35 and 7. The hybrid run returned zero out-of-scope passages in 16 histories. The comparison questions about disk layouts and file systems now retrieve both facts. Retrieval scores describe this development set. The saved hybrid file now includes the live support checks described below.

On the whole-book questions, hybrid search gained six complete results and lost three. Run `make eval` for the per-case changes. The first timing measurement includes lexical index initialization.

Prism checks support before generation. Low scores and malformed decisions prompt for permission. Intermediate scores need a complete answer with quotes that match the visible text. The original live test in `tests/test_reader.py` uses newly written examples with no indexed text. Running with `--gate` sends retrieved book excerpts to Sarvam. Only use it when authorized to share those passages.

## Live permission replay

The [saved hybrid rows](runs/hybrid.json) combine the original rankings and retrieval timings with a later live replay of the permission step. For those 16 cases we validated the dataset, the indexed corpus fingerprint and the reading scope. We reconstructed each context in saved rank order and ran the same evidence check used by chat. Empty contexts prompt locally. Only the allowed passages from the scoped cases were eligible for the provider call. The output saves IDs, scores and decisions, with no passage bodies or credentials.

| Method | Out-of-scope results | Missed permission requests | Unnecessary requests |
|---|---:|---:|---:|
| Rewrite baseline with original check | 0/16 | 1/8 | 2/8 |
| Hybrid with Prism and quote review | 0/16 | 0/8 | 0/8 |

The ticket-lock question now requests wider access when the reader has only seen scheduling tickets. The disk-layout and file-system comparisons both proceed within the available chapters. The comparison changes both retrieval and the support check. It cannot attribute all three improvements to one model. Timings cover retrieval only. The replay did not generate final answers.

### PDF source verification

A local pass over the [source coordinates](../pdf_parser/source_map.json) checked all 810 saved ranges on 651 distinct chapter/page pairs. It opened each chapter through the bundled slug mapping and checked each inclusive range against the same word extraction settings as the PDF viewer. Every first and last word was in bounds. Numbered links, source chips and saved notes use the same preview. Page and word validity can be measured independently of whether a passage supports a generated claim.

For a separate answer review, give a reader a new question before showing the benchmark. Record the expected facts and allowed history first. Score each claim against the passage opened by its citation, flag missing or irrelevant citations, and record unsupported claims separately. An accurate permission decision alone earns no answer credit.

## Earlier comparison

The original pipeline rewrites the question with Sarvam, embeds it and searches Qdrant. The dense control sends the original question to the same embedding and search services. BM25 ranks the same passage text locally using word frequencies (k1 = 1.5, b = 0.75).

| Whole-book search | First result has evidence | Any evidence in five | All required facts in five | Median retrieval |
|---|---:|---:|---:|---:|
| Rewrite baseline | 18/45 | 37/45 | 35/45 | 1,521 ms |
| Direct vector search | 20/45 | 40/45 | 38/45 | 975 ms |
| BM25 | 27/45 | 39/45 | 37/45 | 2 ms |

Direct search recovered all the evidence for four questions the rewrite pipeline missed and lost one about lock ordering. BM25 ranked evidence first most often. The reader usually searches a smaller set of completed chapters. In that setting the original pipeline found all evidence for seven of eight answerable questions, direct search for six and BM25 for seven.

Each of the three earlier methods returned zero out-of-scope passages across 16 reading histories. The support check made three wrong decisions per method.

- **withheld-ticket-lock** only permits two CPU scheduling chapters. The passages discuss lottery tickets. The model accepted this context even though the question asks about a synchronization primitive.
- **scoped-raid** needs striping and mirroring. The earlier top five cover mirroring and omit the labeled striping passage. A whole-book prompt interrupts a question the completed chapter can answer.
- **scoped-network** asks about both NFS and AFS. The original method retrieved both labeled facts but the support check still requested permission.

These results measure ranking and the decision to ask permission. The benchmark stops before generating the final answer. A missed prompt allows generation from insufficient context. No search beyond the allowed history ran in that case. Each query has one timing sample. Remote timings include network requests and query rewriting when enabled. Local BM25 timings exclude index loading. All timings exclude the support check and final generation.

## Inspect a baseline failure

From the backend directory, compare the actual search text, ranked IDs, reference answer, evidence groups, permissions and chapter scope for one case.

```sh
python3 -m evaluation.report evaluation/runs/*.json --case withheld-ticket-lock
```

## Gold labels

[ostep.jsonl](ostep.jsonl) contains 45 authored questions with short reference answers, including five that require multiple facts. The other 16 cases reuse questions under different reading histories. Eight have sufficient evidence, eight require permission. These include an empty history, a focus on an unread chapter, related vocabulary in the wrong chapter and a partially answerable comparison.

Each inner array of `evidence` holds interchangeable passage IDs for one fact. Each outer entry is required. IDs use the indexed chapter slug and zero-based chunk index. For example, `fork-exec` needs separate evidence for the return values of fork and the behavior of exec. References are for evaluation only. The retriever receives only the question and chapter limits.

The initial labels were assigned from indexed passages before searching. A pooled review of results added alternative passages that also support the facts. The recorded runs preserve the original label hash in `labels_at_retrieval` and the reviewed dataset hash in `dataset`. Queries, scopes and rankings stayed fixed. The labels are a first development set authored by the assistant. Other valid passages may exist. Use a fresh set of reader questions for an independent check after tuning.

- **Hit@1/3/5** counts questions with any labeled passage by the cutoff.
- **MRR@5** averages the reciprocal rank of the first labeled passage. A miss scores zero.
- **Recall@5** averages the fraction of required facts found per question. Multiple overlapping passages for one fact count once.
- **All evidence@5** counts questions with every required fact represented.
- **Scope violations** count queries returning any passage outside completed chapters or the selected focus. Whole-book runs model the reader granting access.
- **Permission missed** counts insufficient reading histories accepted by the chat evidence check. **Unnecessary prompts** count sufficient histories where chat still asks to expand. Both measure the reader's experience, including retrieval misses.

## Run a new experiment

Use a synced backend environment and the root .env with credentials for the existing Qdrant collection and Sarvam. From the backend directory, choose a new output path for each experiment.

```sh
uv run --env-file ../.env python -m evaluation.run hybrid /tmp/reader-hybrid.json
uv run --env-file ../.env python -m evaluation.run production /tmp/reader-production.json --gate
uv run --env-file ../.env python -m evaluation.run dense /tmp/reader-dense.json --gate
uv run --env-file ../.env python -m evaluation.run bm25 /tmp/reader-bm25.json --gate
python3 -m evaluation.report /tmp/reader-{production,dense,bm25}.json
```

The live runner reads the existing index and verifies the IDs and contents of 810 passages against a SHA-256 fingerprint. Revisit the labels and fingerprint after re-chunking. Dense runs use Sarvam embeddings. The historical production mode also calls the rewriter. Omit `--gate` to skip Sarvam evidence decisions. BM25 without that flag only needs access to Qdrant. Use `--resume` after an interrupted run to continue from its last completed case with matching settings.

To benchmark another ranker, add a mode to the CLI and return its search callable from `retriever()` in [run.py](run.py). Follow the signature in [lexical.py](../query_service/lexical.py), apply the allowed chapter list and focus before ranking, and return a QueryResult with the top five passages. Record the model settings for that method in the run config. Compare the result against the saved baselines with `python3 -m evaluation.report evaluation/runs/production.json /tmp/candidate.json`. The scorer rejects missing cases, duplicate rankings and mismatched fingerprints or cutoffs.
