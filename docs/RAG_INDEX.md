# RAG vector index — Atlas setup

Verified 2026-12-20: `rag_chunks` has **no** search or vector index
today (`list_search_indexes` returns none), so this is the only index
needed. Atlas free tier (M0) allows max 3 search/vector indexes total;
this uses 1.

## Index definition

Collection: `rag_chunks` — index name `rag_chunks_vector`

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768,
      "similarity": "cosine" },
    { "type": "filter", "path": "kind" },
    { "type": "filter", "path": "subject" },
    { "type": "filter", "path": "year" },
    { "type": "filter", "path": "use_scope" },
    { "type": "filter", "path": "sourceId" }
  ]
}
```

Notes:
- `numDimensions` must equal `RAG_VECTOR_DIMS` (default 768).
- `textKind` is intentionally NOT a filter field — OCR chunks are
  excluded in `rag_search.search_rag` after over-fetch.
- `kind=lesson` and `use_scope=personal_only` exclusions are pushed into
  the `$vectorSearch` filter where the field is indexed.

## Steps in the Atlas UI

1. atlas.mongodb.com → your cluster → **Browse Collections** →
   `css_rehbar` → `rag_chunks`.
2. **Search Indexes** tab → **Create Search Index** → **JSON Editor**.
3. Paste the definition above → **Next** → name it `rag_chunks_vector`
   → **Create Search Index**.
4. Wait for status **Active** (usually a few minutes for ~10k docs).

Or via mongosh:

```js
db.rag_chunks.createSearchIndex({
  name: "rag_chunks_vector",
  type: "vectorSearch",
  definition: { fields: [ /* same as above */ ] }
})
```

## Order of operations (user runs on their machine)

```powershell
# 1. Build chunks (no embeddings yet)
backend\.venv\Scripts\python.exe backend\scripts\build_rag_chunks.py --apply

# 2. Create the Atlas index (UI steps above) — can run in parallel

# 3. Dry-run the embedding job (no API calls)
backend\.venv\Scripts\python.exe backend\scripts\embed_rag_chunks.py

# 4. Real embedding job (resumable; daily cap in settings)
backend\.venv\Scripts\python.exe backend\scripts\embed_rag_chunks.py --apply

# 5. Verify index + run eval (150 questions, ~1 embed call each)
backend\.venv\Scripts\python.exe backend\scripts\rag_eval.py --check-index
backend\.venv\Scripts\python.exe backend\scripts\rag_eval.py --dry-run
backend\.venv\Scripts\python.exe backend\scripts\rag_eval.py
```
