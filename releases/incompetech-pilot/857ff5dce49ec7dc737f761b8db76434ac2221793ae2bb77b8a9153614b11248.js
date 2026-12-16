// The host looks up a reviewed recording; the Worker independently rechecks the exact URL.
lx.on(lx.EVENT_NAMES.request,async ({source,action,info})=>{
 const {isrc,filename}=info.musicInfo;
 if(source!=='local'||action!=='musicUrl'||!/^USUAN\d{7}$/.test(isrc))throw Error('未收录');
 return 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'+encodeURIComponent(filename);
});
lx.send(lx.EVENT_NAMES.inited,{sources:{local:{type:'music',actions:['musicUrl'],qualitys:['original']}}});
