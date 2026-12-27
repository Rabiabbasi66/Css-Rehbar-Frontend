import { apiRequest } from './apiClient';
import { getAuthToken } from './authService';

/**
 * RAG retrieval service — real source passages from the app's own library.
 * Backed by GET /api/rag/search (verified users). Returns retrieved chunks
 * with citations; it never generates an answer.
 */

async function authorizedRequest(path, options = {}) {
  const token = await getAuthToken();
  return apiRequest(path, { ...options, token });
}

export async function searchSources(query, { k = 5 } = {}) {
  const params = new URLSearchParams({ q: query, k: String(k) });
  const response = await authorizedRequest(`/api/rag/search?${params.toString()}`);
  return {
    query: response?.query || query,
    results: Array.isArray(response?.results) ? response.results : [],
  };
}
