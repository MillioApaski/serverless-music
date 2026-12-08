const { EVENT_NAMES, on, send } = lx;

on(EVENT_NAMES.request, async ({ source, action, info }) => {
  if (source !== 'local' || action !== 'musicUrl' || info?.musicInfo?.isrc !== 'USUAN1400037') {
    throw new Error('此试点仅支持 Kevin MacLeod 的 Carefree');
  }
  return 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Carefree.mp3';
});

send(EVENT_NAMES.inited, {
  sources: {
    local: { name: 'Incompetech · 授权试听', type: 'music', actions: ['musicUrl'], qualitys: [] },
  },
});
