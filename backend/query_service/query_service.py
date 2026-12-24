"""
QueryService — orchestrates rephrase → search into one callable.

Returns the rephrased query and ranked search results so the chat
router can build context and start streaming without extra round trips.
"""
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
    ) -> QueryResult:
        rephrased = self._rephraser.rephrase(query)
        results = self._search.search(
            query=rephrased,
            top_k=top_k,
            part=part,
            chapter_slug=chapter_slug,
        )
        return QueryResult(rephrased_query=rephrased, results=results)
