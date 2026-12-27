"""
QueryService — orchestrates rephrase → search into one callable.

Returns the rephrased query and ranked search results so the chat
router can build context and start streaming without extra round trips.
"""
import re
from dataclasses import dataclass

from .rephraser import Rephraser
from .search_service import SearchResult, SearchService


@dataclass
class QueryResult:
    rephrased_query: str
    results: list[SearchResult]


class QueryService:
    def __init__(self, rephraser: Rephraser, search_service: SearchService) -> None:
        self._rephraser = rephraser
        self._search = search_service

    def run(
        self,
        query: str,
        top_k: int = 5,
        part: str | None = None,
        chapter_slug: str | None = None,
        allowed_chapters: list[str] | None = None,
        *,
        rewrite: bool = True,
        hybrid: bool = False,
    ) -> QueryResult:
        if hybrid:
            from .lexical import fuse
            from .search_service import lexical_index

            depth = max(15, top_k)
            dense = self._search.search(
                query=query, top_k=depth, part=part, chapter_slug=chapter_slug,
                allowed_chapters=allowed_chapters,
            )
            index = lexical_index()
            sparse = index.run(query, depth, allowed_chapters, chapter_slug, part)
            # Long comparisons can crowd one topic out of both initial rankings.
            clauses = re.split(r"\b(?:and|but)\s+(?=what|which|how|why|when|where)", query, flags=re.I)
            ranked = fuse([dense, sparse.results], top_k)
            if 1 < len(clauses) <= 3:
                # Reserve equal space for each subquestion, then fill from the fusion.
                candidates = []
                for clause in clauses:
                    matches = index.run(
                        clause, top_k, allowed_chapters, chapter_slug, part
                    )
                    candidates.extend(matches.results[:top_k // len(clauses)])
                unique = {}
                for passage in candidates + ranked:
                    unique.setdefault((passage.chapter_slug, passage.chunk_index), passage)
                ranked = list(unique.values())[:top_k]
            return QueryResult(query, ranked)

        rephrased = self._rephraser.rephrase(query) if rewrite else query
        results = self._search.search(
            query=rephrased,
            top_k=top_k,
            part=part,
            chapter_slug=chapter_slug,
            allowed_chapters=allowed_chapters,
        )
        return QueryResult(rephrased_query=rephrased, results=results)
