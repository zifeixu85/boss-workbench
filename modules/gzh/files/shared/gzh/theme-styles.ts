// 公众号排版的行内样式（纯函数，不碰 DOM）：A梦 公众号写作 Skill 编辑器里的 h2Decoration、quoteDecoration、styles()、renderTopCard，
// 经 A梦 工作台移植成 TypeScript 后搬来，数值、颜色照抄。所有样式写在行内（公众号会丢 <style> 和 class），字体名里的双引号换成单引号。
// 另加了 Skill 解析器排不出来的几样：提示块、脚注、引用和列表里的多段落、嵌套列表。归属：公众号写作模块。
import type { StyleConfig } from './theme-types.ts'
import { resolveTheme, type ResolvedTheme, type ThemeColors } from './theme-config.ts'
type Entries=Record<string,string|number|undefined|null>;
/** 样式对象 → 行内样式字符串（技能 styleString） */
export function styleString(entries:Entries):string{
  return Object.entries(entries).filter(([,value])=>value!==undefined&&value!==null&&value!=='')
    .map(([key,value])=>`${key}:${String(value).replaceAll('"',"'")}`).join(';');
}

const MONO='ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
/** 移植了的 H2 样式（技能 h2Decoration 的 13 种 + 默认左色带 left-band） */
export const H2_VARIANTS=['moyu-chapter','underline','marker','top-rule','boxed','centered','double-rule','brutal','pill','seal','wave','magazine','chalk','left-band'] as const;
/** 移植了的引用样式（技能 quoteDecoration 的 5 种 + 默认 paper） */
export const QUOTE_VARIANTS=['moyu-dashed','line','leaf','brutal','panel','paper'] as const;

function h2Decoration(theme:ThemeColors,accent:string):Entries{
  const base={margin:'1.85em 0 0.82em','font-size':'1.38em'};
  switch(theme.h2Variant){
    case 'moyu-chapter':return {...base,margin:'2.2em 0 1.05em',padding:'0',color:theme.text};
    case 'underline':return {...base,padding:'0 0 0.42em',color:theme.text,'border-bottom':`2px solid ${accent}`};
    case 'marker':return {...base,padding:'0.16em 0.52em',color:accent,'background-color':theme.soft,'border-radius':'0 16px 16px 0','border-left':`6px solid ${accent}`};
    case 'top-rule':return {...base,padding:'0.55em 0 0',color:accent,'border-top':`3px solid ${accent}`};
    case 'boxed':return {...base,padding:'0.48em 0.64em',color:theme.text,'background-color':theme.soft,border:`1px solid ${accent}`,'border-radius':'2px'};
    case 'centered':return {...base,padding:'0.3em 1em 0.5em',color:accent,'text-align':'center','border-bottom':`1px solid ${theme.border}`};
    case 'double-rule':return {...base,padding:'0.42em 0',color:theme.text,'text-align':'center','border-top':`1px solid ${accent}`,'border-bottom':`3px double ${accent}`};
    case 'brutal':return {...base,padding:'0.35em 0.55em',color:theme.text,'background-color':theme.soft,border:`2px solid ${theme.border}`,'box-shadow':`4px 4px 0 ${accent}`};
    case 'pill':return {...base,padding:'0.34em 0.9em',color:accent,'text-align':'center','background-color':theme.soft,'border-radius':'999px'};
    case 'seal':return {...base,padding:'0.46em 0.7em',color:accent,'text-align':'center',border:`1px solid ${accent}`,'border-left':`7px solid ${accent}`,'border-right':`7px solid ${accent}`};
    case 'wave':return {...base,padding:'0.34em 0.65em',color:accent,'background-color':theme.soft,'border-radius':'18px 3px 18px 3px'};
    case 'magazine':return {...base,padding:'0 0 0.28em',color:theme.text,'font-size':'1.55em','border-bottom':`6px solid ${accent}`};
    case 'chalk':return {...base,padding:'0.3em 0',color:accent,'border-bottom':`1px dashed ${accent}`};
    default:return {...base,padding:'0.36em 0.66em',color:accent,'background-color':theme.soft,'border-left':`4px solid ${accent}`};
  }
}

function quoteDecoration(theme:ThemeColors,accent:string):Entries{
  const base={margin:'1.25em 0',padding:'0.92em 1em',color:theme.muted};
  if(theme.quoteVariant==='moyu-dashed')return {...base,color:theme.text,'background-color':'#f9fafb',border:'1px dashed #d1d5db','border-radius':theme.radius,'font-size':'.93em','line-height':'1.65','text-align':'justify'};
  if(theme.quoteVariant==='line')return {...base,'background-color':'transparent','border-left':`3px solid ${accent}`};
  if(theme.quoteVariant==='leaf')return {...base,'background-color':theme.soft,'border-left':`4px solid ${accent}`,'border-radius':'0 14px 14px 0'};
  if(theme.quoteVariant==='brutal')return {...base,color:theme.text,'background-color':theme.soft,border:`2px solid ${theme.border}`};
  if(theme.quoteVariant==='panel')return {...base,'background-color':theme.soft,border:`1px solid ${theme.border}`,'border-radius':theme.radius};
  return {...base,'background-color':theme.soft,'border-left':`3px solid ${accent}`};
}

/** 一套主题落成的全部行内样式；键名就是 render.ts 里用到的元素 */
export type GzhStyles=ReturnType<typeof stylesOf>;

function stylesOf(t:ResolvedTheme){
  const c=t.colors;const accent=t.accent;const code=t.code;const isMoyu=t.isMoyu;
  const {fontSize,lineHeight,paragraphSpacing:spacing,imageRadius}=t;
  const titleFont=c.titleFont!==c.bodyFont?c.titleFont:undefined;
  const commonHeading:Entries={'font-family':titleFont,'font-weight':'700','letter-spacing':'.01em','line-height':'1.38',color:c.text};
  const h1:Entries=isMoyu
    ?{...commonHeading,margin:'0 0 1.15em',padding:'0 0 .7em','font-size':'1.75em','text-align':'left','border-bottom':`3px solid ${accent}`}
    :{...commonHeading,margin:'0 0 1em',padding:'0 0 .62em','font-size':'1.82em','text-align':c.titleAlign,'border-bottom':`2px solid ${accent}`};
  const pre:Entries=isMoyu
    ?{margin:'1.35em 0',padding:'1.08em',overflow:'auto',color:code.fg,'background-color':code.bg,border:'0','border-radius':c.radius,'box-shadow':'0 4px 16px -8px rgba(15,23,42,.4)','font-family':MONO,'font-size':'.9em','line-height':'1.65','white-space':'normal','word-break':'break-word','text-align':'left'}
    :{margin:'1.25em 0',padding:'1.08em',overflow:'auto',color:code.fg,'background-color':code.bg,border:`1px solid ${c.border}`,'border-radius':c.radius,'font-family':MONO,'font-size':'.81em','line-height':'1.65','white-space':'normal','word-break':'break-word','text-align':'left'};
  const quote=quoteDecoration(c,accent);
  return {
    /** 外层：技能的 surface + 正文区 body（顶部卡片夹在两层之间） */
    root:styleString({'max-width':isMoyu?'677px':undefined,margin:isMoyu?'0 auto':undefined,overflow:isMoyu?'hidden':undefined,color:c.text,'background-color':c.background,'font-family':c.bodyFont,'font-size':`${fontSize}px`,'line-height':String(lineHeight),'letter-spacing':isMoyu?'.5px':undefined,'word-break':'break-word','text-align':'left'}),
    /** 正文区左右留白照编辑器“公众号”平台：摸鱼 10px（sideGutter），其他 32px；顶部卡片、卡片下的封面同样 10px */
    body:styleString({padding:isMoyu?'28px 10px 84px':'38px 32px 90px'}),
    h1:styleString(h1),
    h2:styleString({...commonHeading,...h2Decoration(c,accent)}),
    h3:styleString({...commonHeading,margin:'1.7em 0 .8em','font-size':isMoyu?'1.08em':'1.16em',color:isMoyu?c.text:accent}),
    h4:styleString({...commonHeading,margin:'1.4em 0 .55em','font-size':'1em'}),
    p:styleString({margin:`0 0 ${spacing}em`,padding:'0','text-align':'justify'}),
    /** 引用、提示块里的段落：第一段贴顶，后面的段落隔开一点 */
    pBox:styleString({margin:'0'}),
    pBoxNext:styleString({margin:'.6em 0 0'}),
    strong:styleString({color:accent,'font-weight':'700'}),
    em:styleString({color:c.muted,'font-style':'italic'}),
    del:styleString(isMoyu?{padding:'2px 6px',color:c.muted,'background-color':'#f3f4f6','border-radius':'4px','text-decoration':'line-through','font-weight':'600'}:{color:c.muted,'text-decoration':'line-through'}),
    mark:styleString(isMoyu?{padding:'0 4px',color:'#111827','background-color':c.highlight,'border-radius':'2px','font-weight':'600'}:{padding:'.08em .24em',color:c.text,'background-color':c.soft}),
    underline:styleString(isMoyu?{'border-bottom':`2px solid ${c.underline}`,'font-weight':'600'}:{'border-bottom':`1px solid ${accent}`,'font-weight':'600'}),
    link:styleString({color:accent,'text-decoration':'none','border-bottom':`1px solid ${accent}`}),
    code:styleString({padding:isMoyu?'2px 6px':'.12em .34em',color:isMoyu?'#1f2937':accent,'background-color':c.code,'border-radius':'4px','font-family':MONO,'font-size':isMoyu?'.92em':'.88em','font-weight':isMoyu?'600':undefined}),
    pre:styleString(pre),
    codeLabel:styleString({display:'block',margin:'0 0 .6em',color:code.comment,'font-size':'.72em','font-weight':'700','letter-spacing':'.08em','text-transform':'uppercase'}),
    preCode:styleString({display:'block',color:code.fg,'white-space':'normal'}),
    quote:styleString(quote),
    /** 摸鱼：开篇引用（第一个 H2 之前）是居中金句卡 */
    leadQuote:styleString(isMoyu?{margin:'0 0 1.55em',padding:'14px 16px',color:accent,'background-color':'transparent',border:`1px dashed ${c.accentSoft}`,'border-radius':c.radius,'font-size':'1.04em','font-weight':'700','line-height':'1.65','text-align':'center'}:quote),
    /** Obsidian 提示块（技能没有，按主题的浅底 + 主色左边线） */
    callout:styleString({margin:'1.25em 0',padding:'0.92em 1em',color:c.text,'background-color':c.soft,'border-left':`4px solid ${accent}`,'border-radius':isMoyu?c.radius:'4px'}),
    calloutTitle:styleString({margin:'0 0 .4em',color:accent,'font-weight':'700','line-height':'1.6'}),
    list:styleString({margin:`0 0 ${spacing}em`,padding:'0 0 0 1.45em'}),
    listNested:styleString({margin:'.36em 0 0',padding:'0 0 0 1.3em'}),
    li:styleString({margin:'.36em 0',padding:'0 0 0 .12em'}),
    liTask:styleString({margin:'.36em 0',padding:'0 0 0 .12em','list-style':'none','margin-left':'-1.2em'}),
    taskMarker:styleString({display:'inline-block',width:'1.25em',color:accent,'font-weight':'700'}),
    pList:styleString({margin:'0 0 .4em'}),
    moyuList:styleString({margin:`0 0 ${spacing}em`,padding:'0'}),
    moyuListNested:styleString({margin:'.6em 0 0',padding:'0'}),
    moyuListRow:styleString({display:'flex','align-items':'flex-start',gap:'10px',margin:'0 0 12px'}),
    moyuOrderedMarker:styleString({display:'inline-flex','align-items':'center','justify-content':'center',width:'22px',height:'22px',color:'#ffffff','background-color':accent,'font-size':'11px','font-weight':'700','border-radius':'50%','flex-shrink':'0','line-height':'22px'}),
    moyuBulletMarker:styleString({display:'inline-block',width:'7px',height:'7px',margin:'.62em 7px 0 5px','background-color':accent,'border-radius':'50%','flex-shrink':'0',overflow:'hidden'}),
    // 技能这里还写了 margin:0、color、line-height，和外层一样（继承得到），省掉以免长文超出公众号接口的字数
    moyuListContent:styleString({flex:'1','min-width':'0','text-align':'justify'}),
    moyuListP:styleString({margin:'0'}),
    moyuListPNext:styleString({margin:'.4em 0 0'}),
    figure:styleString(isMoyu?{margin:'1.7em 0',padding:'6px','background-color':'transparent',border:`1px solid ${c.border}`,'border-radius':'12px'}:{margin:'1.62em 0',padding:'0'}),
    img:styleString({display:'block',width:isMoyu?'auto':'100%','max-width':'100%',height:'auto',margin:'0 auto','border-radius':`${imageRadius}px`}),
    caption:styleString({margin:'.58em 0 0',color:c.muted,'font-size':'.78em','text-align':'center','line-height':'1.55'}),
    hr:styleString({height:'1px',margin:'2em 18%',border:'0','background-color':c.border}),
    tableWrap:styleString({width:'100%',margin:'1.3em 0',overflow:'auto','border-radius':isMoyu?'10px':undefined,border:isMoyu?`1px solid ${c.border}`:undefined}),
    table:styleString({width:'100%',margin:'0','border-collapse':'collapse','font-size':'.9em'}),
    th:styleString(isMoyu?{padding:'8px 12px','text-align':'left',color:'#ffffff','background-color':accent,'font-weight':'700'}:{padding:'.58em .65em','text-align':'left',color:accent,'background-color':c.soft,border:`1px solid ${c.border}`}),
    td:styleString(isMoyu?{padding:'8px 12px',color:c.text,'border-bottom':`1px solid ${c.border}`}:{padding:'.58em .65em',border:`1px solid ${c.border}`}),
    tableRowAlt:styleString({'background-color':isMoyu?c.soft:'#f9fafb'}),
    cardTable:styleString({margin:'1.3em 0',padding:'16px','background-color':c.soft,border:`1px solid ${c.accentSoft}`,'border-radius':'12px'}),
    cardTrack:styleString({display:'flex','align-items':'stretch',gap:'8px',width:'100%',overflow:'auto',padding:'0 0 4px'}),
    card:styleString({flex:'1','min-width':'132px',padding:'12px','background-color':'transparent',border:`1px solid ${c.border}`,'border-top':`4px solid ${accent}`,'border-radius':'9px','box-sizing':'border-box'}),
    cardTitle:styleString({margin:'0 0 9px',color:accent,'font-size':'13px','font-weight':'800','line-height':'1.45'}),
    cardRow:styleString({margin:'0',padding:'7px 0','border-top':`1px solid ${c.border}`}),
    cardLabel:styleString({display:'block',margin:'0 0 3px',color:'#9ca3af','font-size':'9px','font-weight':'700','letter-spacing':'.08em'}),
    cardValue:styleString({display:'block',color:c.text,'font-size':'12px','line-height':'1.55'}),
    subtitle:styleString({padding:'0 2px 1px','border-bottom':`5px solid ${c.highlight}`}),
    chapter:styleString({display:'flex','align-items':'center',gap:'16px',margin:'2.2em 0 1.05em',padding:'0',color:c.text,'font-family':titleFont}),
    chapterIndex:styleString({display:'inline-block','min-width':'34px','text-align':'center','flex-shrink':'0'}),
    chapterNumber:styleString({display:'block',margin:'0',color:accent,'font-size':'28px','font-weight':'900','letter-spacing':'-2px','line-height':'1'}),
    chapterLabel:styleString({display:'block',margin:'2px 0 0',color:'#d1d5db','font-size':'8px','font-weight':'700','letter-spacing':'2px','line-height':'1'}),
    chapterDivider:styleString({display:'inline-block',width:'1px',height:'36px','background-color':c.border,'flex-shrink':'0',overflow:'hidden'}),
    chapterText:styleString({display:'inline-block',color:'#111827','font-size':'17px','font-weight':'900','letter-spacing':'.3px','line-height':'1.35'}),
    toc:styleString({margin:'0 0 2em',padding:'14px 0 2px','border-top':`1px solid ${c.border}`}),
    tocLabel:styleString({margin:'0 0 10px',color:'#9ca3af','font-size':'10px','font-weight':'600','letter-spacing':'2px','text-transform':'uppercase'}),
    tocTrack:styleString({display:'flex',gap:'8px',width:'100%',overflow:'auto',padding:'0 0 10px'}),
    tocCard:styleString({display:'inline-block','min-width':'116px',padding:'10px 12px',color:c.text,'background-color':'transparent',border:`1px solid ${c.border}`,'border-radius':'8px','box-sizing':'border-box'}),
    tocCardActive:styleString({display:'inline-block','min-width':'116px',padding:'10px 12px',color:'#ffffff','background-color':accent,border:`1px solid ${accent}`,'border-radius':'8px','box-sizing':'border-box'}),
    tocNumber:styleString({display:'block',margin:'0 0 4px','font-size':'9px','font-weight':'700','letter-spacing':'1px',opacity:'.72'}),
    tocTitle:styleString({display:'block','font-size':'12px','font-weight':'700','line-height':'1.45'}),
    // 顶部作者名片（技能 renderTopCard 的 author 分支）
    authorCard:styleString({display:'flex','align-items':'center',gap:'12px',margin:'22px 10px 0',padding:'12px 14px',background:c.soft,border:`1px solid ${c.accentSoft}`,'border-radius':'12px'}),
    authorAvatar:styleString({display:'inline-flex','align-items':'center','justify-content':'center',width:'38px',height:'38px','flex-shrink':'0',color:'#ffffff','background-color':accent,'border-radius':'11px','font-size':'18px','font-weight':'900','line-height':'38px'}),
    /** 作者名片上的头像图（给了 authorAvatar 时代替上面的首字方块） */
    authorAvatarImg:styleString({display:'block',width:'46px',height:'46px','flex-shrink':'0',margin:'0','border-radius':'50%','object-fit':'cover',border:'2px solid #ffffff','box-shadow':`0 0 0 1px ${c.accentSoft}`}),
    authorMeta:styleString({display:'block','min-width':'0',flex:'1'}),
    authorName:styleString({display:'block',color:'#111827','font-size':'13px','font-weight':'800','line-height':'1.4'}),
    authorBio:styleString({display:'block','margin-top':'2px',color:'#6b7280','font-size':'10px','line-height':'1.45'}),
    /** 作者名片的第二行短信息（authorMeta） */
    authorMetaLine:styleString({display:'block','margin-top':'3px',color:accent,'font-size':'10px','line-height':'1.45'}),
    authorLabel:styleString({display:'inline-block','flex-shrink':'0',padding:'3px 8px',color:accent,border:`1px solid ${c.accentSoft}`,'border-radius':'999px','font-size':'9px','font-weight':'700','background-color':'transparent'}),
    // 顶部杂志封面卡（技能 renderTopCard 的 magazine 分支）
    magazineCard:styleString({margin:'24px 10px 0',border:`1px solid ${c.accentSoft}`,'border-radius':'16px',overflow:'hidden'}),
    magazineInner:styleString({padding:'22px 22px 18px'}),
    magazineHead:styleString({display:'flex','align-items':'center',gap:'8px','margin-bottom':'18px'}),
    magazineDot:styleString({display:'inline-block',width:'7px',height:'7px',background:accent,'border-radius':'50%',overflow:'hidden'}),
    magazineLabel:styleString({color:accent,'font-size':'10px','font-weight':'800','letter-spacing':'2px'}),
    magazineRule:styleString({display:'inline-block',flex:'1',height:'1px','background-color':c.accentSoft,overflow:'hidden'}),
    magazineKicker:styleString({color:'#9ca3af','font-size':'9px'}),
    magazineTitle:styleString({margin:'0 0 12px',color:'#111827','font-size':'23px','font-weight':'900','line-height':'1.18','letter-spacing':'-.7px'}),
    magazineBio:styleString({margin:'0',color:'#9ca3af','font-size':'11px','line-height':'1.6'}),
    /** 底部品牌条：纯主色（不用渐变），左边头像 + 作者名，右边第二行短信息 */
    magazineFoot:styleString({display:'flex','align-items':'center','justify-content':'space-between',padding:'10px 22px',color:'#ffffff',background:accent}),
    magazineWho:styleString({display:'flex','align-items':'center',gap:'8px'}),
    magazineAvatar:styleString({display:'block',width:'24px',height:'24px',margin:'0','border-radius':'50%','object-fit':'cover',border:'1.5px solid rgba(255,255,255,.85)'}),
    magazineAuthor:styleString({'font-size':'12px','font-weight':'700'}),
    magazineTag:styleString({'font-size':'10px',opacity:'.88','letter-spacing':'1px'}),
    /** 封面卡标题里 ==强调== 的那几个字 */
    magazineEmphasis:styleString({color:accent}),
    // 封面放进正文（技能 renderCoverHtml / renderInlineCover）：最上面整宽一张；顶部卡片下面带圆角；第一段后面就是普通图片卡片（figure + img）
    cover:styleString({width:'100%',margin:'0',padding:'0','background-color':c.soft}),
    coverAfterCard:styleString({width:'auto',margin:'18px 10px 0',padding:'0','background-color':'transparent','border-radius':'12px',overflow:'hidden'}),
    coverImg:styleString({display:'block',width:'100%',height:'auto','aspect-ratio':'2.35 / 1','object-fit':'cover',margin:'0'}),
    // 脚注（技能没有，按主题配色）
    sup:styleString({'font-size':'.75em',color:accent}),
    notes:styleString({margin:'2em 0 0',padding:'.8em 0 0','border-top':`1px solid ${c.border}`}),
    note:styleString({margin:'0 0 .4em',color:c.muted,'font-size':'.82em','line-height':'1.6'}),
  };
}

/** 设置 → 全部行内样式。theme 是落地后的颜色尺寸（渲染器要用它判断摸鱼版式、表格排法、顶部卡片） */
export function buildStyles(cfg:StyleConfig):GzhStyles&{theme:ResolvedTheme}{
  const theme=resolveTheme(cfg);
  return {...stylesOf(theme),theme};
}
