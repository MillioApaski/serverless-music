import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../apps/worker/src/index';
import { pilotAudioUrl, pilotPlaylist, pilotRecording, pilotSourceId } from '../packages/core/src/pilot-track';
import { importFile } from '../packages/playlist/src/import';
import { exportCsv, importCsv } from '../packages/playlist/src/csv';

const env = {APP_ENV:'local', DEV_IDENTITY:'pilot-user', STREAM_SECRET:'test-secret-longer-than-thirty-two-bytes'};
const origin = 'http://localhost';
const post = (path: string, body: unknown) => app.request(origin + path, {
  method:'POST', headers:{origin, 'content-type':'application/json'}, body:JSON.stringify(body),
}, env);
const request = {sourceId:pilotSourceId, url:pilotAudioUrl, mode:'proxy'};

afterEach(() => vi.unstubAllGlobals());

describe('single-recording playback pilot', () => {
  it('matches exact recording identifiers, survives CSV export/import and does not guess by title', () => {
    const {name, tracks:[track]} = importFile(pilotPlaylist);
    expect(pilotRecording(track)).toBe('USUAN1400037');
    expect(pilotRecording(importCsv(exportCsv(name, [track]), name).tracks[0])).toBe('USUAN1400037');
    expect(pilotRecording({...track, isrc:'us-uan-14-00037', identifiers:[]})).toBe('USUAN1400037');
    expect(pilotRecording({...track, isrc:undefined, identifiers:[]})).toBeUndefined();
    expect(pilotRecording({...track, isrc:'USUAN1400038'})).toBeUndefined();
  });

  it('limits the pilot to a proxy session for its catalogued recording', async () => {
    for (const payload of [{...request, mode:'direct'}, {...request, mode:'redirect'}, {...request, url:pilotAudioUrl+'?other=1'}]) {
      expect((await post('/api/playback/session', payload)).status).toBe(403);
    }
    expect((await post('/api/sources/'+pilotSourceId+'/request', {url:pilotAudioUrl})).status).toBe(403);
  });

  it('streams a bounded range with MP3 MIME and enforces session identity', async () => {
    const fetcher = vi.fn(async (upstream: Request) => {
      expect(upstream.url).toBe(pilotAudioUrl);
      expect(upstream.headers.get('range')).toBe('bytes=0-2');
      return new Response('ID3', {status:206, headers:{
        'content-type':'application/octet-stream', 'content-range':'bytes 0-2/100', 'content-length':'3',
      }});
    });
    vi.stubGlobal('fetch', fetcher);
    const session = await post('/api/playback/session', request);
    expect(session.status).toBe(200);
    const {url} = await session.json() as {url:string};
    const media = await app.request(origin+url, {headers:{range:'bytes=0-2'}}, env);
    expect(media.status).toBe(206);
    expect(media.headers.get('content-type')).toBe('audio/mpeg');
    expect(media.headers.get('content-range')).toBe('bytes 0-2/100');
    expect(await media.text()).toBe('ID3');
    expect((await app.request(origin+url, undefined, {...env, DEV_IDENTITY:'another-user'})).status).toBe(403);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
