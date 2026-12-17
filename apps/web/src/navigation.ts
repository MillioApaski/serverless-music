export const pageNames={
 overview:'发现',catalog:'开放曲库',search:'音乐搜索',lists:'我的歌单',favorites:'我的收藏',history:'最近播放',
 import:'歌单导入',settings:'设置',sources:'音源实验室',evidence:'验证记录',lyrics:'正在播放',
} as const;
export type Page=keyof typeof pageNames;
const paths:Record<Page,string>={overview:'',catalog:'catalog',search:'search',lists:'library',favorites:'favorites',history:'history',import:'import',settings:'settings',sources:'sources',evidence:'checks',lyrics:'now-playing'};
export function readPage():Page{
 const slug=location.hash.slice(1);
 return (Object.keys(paths) as Page[]).find(key=>paths[key]===slug)??'overview';
}
export function pageUrl(page:Page){return paths[page]?'#'+paths[page]:'/';}
