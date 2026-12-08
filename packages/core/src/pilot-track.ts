import type { Track } from './index';

export const pilotSourceId = 'incompetech-pilot';
export const pilotAudioUrl = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Carefree.mp3';
export const pilotCredit = {
  title: 'Carefree',
  artist: 'Kevin MacLeod',
  work: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400037',
  license: 'https://creativecommons.org/licenses/by/4.0/',
} as const;

const pilotIsrc = 'USUAN1400037';

export function pilotRecording(track: Track): string | undefined {
  const isrc = track.isrc?.trim().toUpperCase().replace(/-/g, '');
  if (isrc !== undefined) return isrc === pilotIsrc ? pilotIsrc : undefined;
  return track.identifiers.some(item => item.platform === 'local' && item.id === pilotIsrc)
    ? pilotIsrc
    : undefined;
}

export const pilotPlaylist = {
  name: '开放授权试听',
  platform: 'native',
  tracks: [{
    id: 'local:' + pilotIsrc,
    title: pilotCredit.title,
    artists: [pilotCredit.artist],
    isrc: pilotIsrc,
    identifiers: [{ platform: 'local', id: pilotIsrc }],
  }],
} as const;
