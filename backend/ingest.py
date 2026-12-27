"""
Ingestion script: PDF -> chunks -> Sarvam embeddings -> Qdrant

Usage:
    uv run --env-file ../.env python ingest.py

Reads QDRANT_URL, QDRANT_API_KEY, and SARVAM_API_KEY from the environment.
"""
import os
import logging

from pdf_parser.pdf_plumber import PDFPlumberParser
from pdf_parser.pdf_service import PDFService
from chunker.text_chunker import TextChunker
from chunker.chunker_service import ChunkerService
from chunker.chunker import ChunkRecord
from llm_provider.sarvam import SarvamProvider
from llm_provider.llm_provider_service import LLMProviderService
from embedder.sarvam_embedder import SarvamEmbedder
from embedder.embedder_service import EmbedderService
from vector_store.qdrant_store import QdrantStore

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Chapter manifest
# Each entry: (pdf_stem, slug, chapter_num, chapter_title, part)
# Use the numbered PDFs in the reader, including the opening and closing dialogues.
# ---------------------------------------------------------------------------
CHAPTERS = [
    # ----------------------------------------------------------------
    # Intro
    # ----------------------------------------------------------------
    ("intro/dialogue-threeeasy", "dialogue-threeeasy", 1,  "A Dialogue on the Book",                   "intro"),
    ("intro/intro",              "intro",              2,  "Introduction to Operating Systems",         "intro"),

    # ----------------------------------------------------------------
    # Virtualization — CPU
    # ----------------------------------------------------------------
    ("virtualization/cpu-intro",        "cpu-intro",        4,  "The Abstraction: The Process",             "virtualization"),
    ("virtualization/cpu-api",          "cpu-api",          5,  "Interlude: Process API",                   "virtualization"),
    ("virtualization/cpu-mechanisms",   "cpu-mechanisms",   6,  "Mechanism: Limited Direct Execution",      "virtualization"),
    ("virtualization/cpu-sched",        "cpu-sched",        7,  "Scheduling: Introduction",                 "virtualization"),
    ("virtualization/cpu-sched-mlfq",   "cpu-sched-mlfq",   8,  "Scheduling: Multi-Level Feedback Queue",  "virtualization"),
    ("virtualization/cpu-sched-lottery","cpu-sched-lottery",9,  "Scheduling: Proportional Share",          "virtualization"),
    ("virtualization/cpu-sched-multi",  "cpu-sched-multi",  10, "Multiprocessor Scheduling (Advanced)",    "virtualization"),
    ("virtualization/cpu-dialogue", "cpu-dialogue", 11, "Summary Dialogue on CPU Virtualization", "virtualization"),
    ("virtualization/dialogue-vm", "dialogue-vm", 12, "A Dialogue on Memory Virtualization", "virtualization"),
    # Virtualization — Memory
    ("virtualization/vm-intro",           "vm-intro",           13, "The Abstraction: Address Spaces",         "virtualization"),
    ("virtualization/vm-api",             "vm-api",             14, "Interlude: Memory API",                   "virtualization"),
    ("virtualization/vm-mechanism",       "vm-mechanism",       15, "Mechanism: Address Translation",          "virtualization"),
    ("virtualization/vm-segmentation",    "vm-segmentation",    16, "Segmentation",                            "virtualization"),
    ("virtualization/vm-freespace",       "vm-freespace",       17, "Free-Space Management",                   "virtualization"),
    ("virtualization/vm-paging",          "vm-paging",          18, "Introduction to Paging",                  "virtualization"),
    ("virtualization/vm-tlbs",            "vm-tlbs",            19, "Paging: Faster Translations (TLBs)",      "virtualization"),
    ("virtualization/vm-smalltables",     "vm-smalltables",     20, "Paging: Smaller Tables",                  "virtualization"),
    ("virtualization/vm-beyondphys",      "vm-beyondphys",      21, "Beyond Physical Memory: Mechanisms",      "virtualization"),
    ("virtualization/vm-beyondphys-policy","vm-beyondphys-policy",22,"Beyond Physical Memory: Policies",       "virtualization"),
    ("virtualization/vm-complete",        "vm-complete",        23, "Complete Virtual Memory Systems",         "virtualization"),
    ("virtualization/vm-dialogue", "vm-dialogue", 24, "Summary Dialogue on Memory Virtualization", "virtualization"),

    # ----------------------------------------------------------------
    # Concurrency
    # ----------------------------------------------------------------
    ("concurrency/threads-intro",      "threads-intro",      26, "Concurrency: An Introduction",             "concurrency"),
    ("concurrency/threads-api",        "threads-api",        27, "Interlude: Thread API",                    "concurrency"),
    ("concurrency/threads-locks",      "threads-locks",      28, "Locks",                                    "concurrency"),
    ("concurrency/threads-locks-usage","threads-locks-usage",29, "Lock-based Concurrent Data Structures",    "concurrency"),
    ("concurrency/threads-cv",         "threads-cv",         30, "Condition Variables",                      "concurrency"),
    ("concurrency/threads-sema",       "threads-sema",       31, "Semaphores",                               "concurrency"),
    ("concurrency/threads-bugs", "threads-bugs", 32, "Common Concurrency Problems", "concurrency"),
    ("concurrency/threads-events", "threads-events", 33, "Event-based Concurrency (Advanced)", "concurrency"),
    ("concurrency/threads-dialogue", "threads-dialogue", 34, "Summary Dialogue on Concurrency", "concurrency"),

    # ----------------------------------------------------------------
    # Persistence
    # ----------------------------------------------------------------
    ("persistence/file-devices", "file-devices", 36, "I/O Devices", "persistence"),
    ("persistence/file-disks", "file-disks", 37, "Hard Disk Drives", "persistence"),
    ("persistence/file-raid", "file-raid", 38, "Redundant Arrays of Inexpensive Disks", "persistence"),
    ("persistence/file-intro", "file-intro", 39, "Interlude: Files and Directories", "persistence"),
    ("persistence/file-implementation", "file-implementation", 40, "File System Implementation", "persistence"),
    ("persistence/file-ffs", "file-ffs", 41, "Fast File System (FFS)", "persistence"),
    ("persistence/file-journaling",    "file-journaling",    42, "Journaling (or Write-Ahead Logging)",      "persistence"),
    ("persistence/file-lfs",           "file-lfs",           43, "Log-structured File System (LFS)",         "persistence"),
    ("persistence/file-ssd",           "file-ssd",           44, "Flash-based SSDs",                         "persistence"),
    ("persistence/file-integrity",     "file-integrity",     45, "Data Integrity and Protection",            "persistence"),
    ("persistence/file-dialogue", "file-dialogue", 46, "Summary Dialogue on Persistence", "persistence"),
    ("persistence/dialogue-distribution", "dialogue-distribution", 47, "A Dialogue on Distribution", "persistence"),
    ("persistence/dist-intro",         "dist-intro",         48, "Distributed Systems",                      "persistence"),
    ("persistence/dist-nfs",           "dist-nfs",           49, "Sun's Network File System (NFS)",          "persistence"),
    ("persistence/dist-afs",           "dist-afs",           50, "The Andrew File System (AFS)",             "persistence"),
    ("persistence/dist-dialogue", "dist-dialogue", 51, "Summary Dialogue on Distribution", "persistence"),

    # ----------------------------------------------------------------
    # Security
    # ----------------------------------------------------------------
    ("security/dialogue-security", "dialogue-security", 52, "A Dialogue on Security", "security"),
    ("security/security-intro",        "security-intro",        53, "A Dialogue on Security",                "security"),
    ("security/security-authentication","security-authentication",54,"Authentication",                       "security"),
    ("security/security-access",       "security-access",       55, "Access Control",                        "security"),
    ("security/security-crypto",       "security-crypto",       56, "Cryptography",                          "security"),
    ("security/security-distributed",  "security-distributed",  57, "Distributed System Security",          "security"),
]

OSTEP_DIR = os.path.join(os.path.dirname(__file__), "ostep")
EMBED_BATCH_SIZE = 32   # chunks per embedding API call


def build_services() -> tuple[PDFService, ChunkerService, EmbedderService, QdrantStore]:
    pdf_service = PDFService(parser=PDFPlumberParser())
    chunk_service = ChunkerService(chunker=TextChunker())

    llm_service = LLMProviderService(
        provider=SarvamProvider(),
        model_uri=os.environ.get("SARVAM_EMBED_MODEL", "embeddinggemma-2"),
    )
    embed_service = EmbedderService(embedder=SarvamEmbedder(llm_service))

    return pdf_service, chunk_service, embed_service, QdrantStore()


def insert_chunks(store: QdrantStore, records: list[ChunkRecord], embeddings: list[list[float]]) -> None:
    store.upsert(records, embeddings)


def run() -> None:
    pdf_service, chunk_service, embed_service, vector_store = build_services()

    vector_store.ensure_filter_indexes()

    for pdf_stem, slug, chapter_num, chapter_title, part in CHAPTERS:
        if vector_store.has_chapter(slug):
            log.info("skip  %-30s (already in vector store)", slug)
            continue

        pdf_path = os.path.join(OSTEP_DIR, f"{pdf_stem}.pdf")
        if not os.path.isfile(pdf_path):
            log.warning("missing pdf: %s — skipping", pdf_path)
            continue

        log.info("parse %-30s %s", slug, pdf_path)
        chapter = pdf_service.parse_file(pdf_path, slug=slug)

        records = chunk_service.chunk_chapter(
            chapter=chapter,
            chapter_num=chapter_num,
            chapter_title=chapter_title,
            part=part,
        )
        log.info("  → %d chunks", len(records))

        all_embeddings: list[list[float]] = []
        for i in range(0, len(records), EMBED_BATCH_SIZE):
            batch_records = records[i : i + EMBED_BATCH_SIZE]
            texts = [r.content for r in batch_records]
            log.info("  embed batch %d/%d", i // EMBED_BATCH_SIZE + 1,
                     -(-len(records) // EMBED_BATCH_SIZE))
            results = embed_service.embed(texts)
            all_embeddings.extend(r.embedding for r in results)

        insert_chunks(vector_store, records, all_embeddings)
        log.info("  ✓ inserted %d chunks for %s", len(records), slug)

    log.info("Ingestion complete.")


if __name__ == "__main__":
    run()
