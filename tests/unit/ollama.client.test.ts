import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';

import { OllamaClient } from '../../src/llm/ollama.client';

const request = { system: 'sys', user: 'usr', schema: { type: 'object' } };
const answer = () => new Response(JSON.stringify({ message: { content: '{"ok":true}' } }));

const client = (fetch: typeof globalThis.fetch, timeoutMs?: number) =>
  new OllamaClient({ baseUrl: 'http://ollama.test/', model: 'some-model', fetch, timeoutMs });

describe('OllamaClient', () => {
  it('sends one chat request and returns the content of the answer', async () => {
    const fetch = jest.fn(async (_url: unknown, _init?: RequestInit) => answer());

    await expect(client(fetch).chat(request)).resolves.toBe('{"ok":true}');

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('http://ollama.test/api/chat');
    expect(init!.method).toBe('POST');
    expect(JSON.parse(init!.body as string)).toEqual({
      model: 'some-model',
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'usr' },
      ],
      stream: false,
      format: { type: 'object' },
      options: { temperature: 0.1, num_ctx: 8192, num_predict: 1024 },
    });
  });

  it('throws when the server cannot be reached', async () => {
    const fetch = jest.fn().mockRejectedValue(new Error('fetch failed'));

    await expect(client(fetch).chat(request)).rejects.toThrow(
      'Could not reach Ollama at http://ollama.test: fetch failed',
    );
  });

  it('throws on an HTTP error, with what Ollama said', async () => {
    const fetch = jest.fn(async () => new Response('model not found', { status: 404 }));

    await expect(client(fetch).chat(request)).rejects.toThrow(
      'Ollama returned HTTP 404: model not found',
    );
  });

  it.each(['not json', '{}', 'null'])('throws on the unexpected response %s', async (body) => {
    const fetch = jest.fn(async () => new Response(body));

    await expect(client(fetch).chat(request)).rejects.toThrow(
      "Ollama's response has no message content.",
    );
  });

  it('throws when no answer arrives in time', async () => {
    // Like the real fetch: it rejects only when the signal aborts.
    const fetch = (_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
      });

    await expect(client(fetch, 50).chat(request)).rejects.toThrow(
      'Ollama did not answer within 0.05 seconds.',
    );
  });

  // A real local server and the real fetch: the headers arrive, the body never ends.
  describe('with a response body that stalls', () => {
    let server: Server;
    let baseUrl: string;

    beforeAll(async () => {
      server = createServer((_req, res) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write('{"message":');
      });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterAll(() => {
      server.closeAllConnections();
      server.close();
    });

    it('still times out', async () => {
      const slow = new OllamaClient({ baseUrl, model: 'm', timeoutMs: 300 });

      await expect(slow.chat(request)).rejects.toThrow('Ollama did not answer within 0.3 seconds.');
    });
  });
});
