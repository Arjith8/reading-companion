import os
import psycopg
from psycopg.rows import dict_row


def get_connection() -> psycopg.Connection:
    """Return a new connection using DATABASE_URL from the environment."""
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row)
