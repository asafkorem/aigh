const API = 'https://api.github.com';

export class SignedOut extends Error {}

export class GitHub {
  constructor(private readonly token: string) {}

  async rest<T>(path: string): Promise<T> {
    return (await this.request(path)).json();
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    return (await this.request(path, { method: 'POST', body: JSON.stringify(body) })).json();
  }

  /** Follows the Link header's next pages until `max` items. */
  async restPages<T>(path: string, max: number): Promise<T[]> {
    const items: T[] = [];
    let url: string | null = path;
    while (url && items.length < max) {
      const res = await this.request(url);
      items.push(...((await res.json()) as T[]));
      url = res.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
    }
    return items.slice(0, max);
  }

  /** Returns the data even when some fields failed, as a blame of one missing path does; null fields mark them. */
  async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const res = await this.request('/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) });
    const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (!body.data) throw new Error(body.errors?.[0]?.message ?? 'GitHub GraphQL returned no data');
    return body.data;
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(path.startsWith('https://') ? path : API + path, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (res.status === 401) throw new SignedOut('GitHub rejected the token');
    if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`);
    return res;
  }
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
