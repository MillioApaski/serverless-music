lx.on(lx.EVENT_NAMES.request,async ({source,action,info})=>{
 const id=info.musicInfo.isrc;
 if(source!=='local'||action!=='musicUrl'||!/^helix-[1-7]$/.test(id))throw Error('未收录');
 return 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-'+id.slice(6)+'.mp3';
});
lx.send(lx.EVENT_NAMES.inited,{sources:{local:{type:'music',actions:['musicUrl'],qualitys:['192k']}}});
