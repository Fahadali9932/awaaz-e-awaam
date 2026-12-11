export async function fetchWithoutRedirects(
  fetcher: typeof fetch,
  url: string,
  options: RequestInit,
): Promise<Response> {
  // Cloudflare Workers rejects redirect: 'error' before sending the request.
  // Manual mode keeps credentials and challenge tokens on the configured origin.
  const response = await fetcher(url, { ...options, redirect: 'manual' });
  if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
    void response.body?.cancel().catch(() => {});
    throw new Error('Unexpected upstream redirect');
  }
  return response;
}
