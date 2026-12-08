// 摸鱼杂志版式的专属元素：PART 章节标题、INDEX·全文导览、顶部作者名片 / 杂志封面卡、小表格转卡片组。
// 搬自 A梦 公众号写作 Skill（renderHeading / renderMoyuToc / renderTopCard / renderTable）的工作台移植版。只拼字符串；传进来的 inner / cells 已经转义或渲染过。
// <span leaf=""> 是公众号编辑器的文字节点写法，留着它，空的装饰块（圆点、分隔线）粘贴后才不会被吞掉。归属：公众号写作模块。
import type { ResolvedTheme } from './theme-config.ts'
import type { GzhStyles } from './theme-styles.ts'
import { escapeHtml } from './escape.ts'
type Styles=GzhStyles&{theme:ResolvedTheme};
const leaf=(inner:string)=>`<span leaf="">${inner}</span>`;
/** 结语章：最后一个 H2 的标题里有这些词时，显示 /// LAST */
export const CONCLUSION=/写在最后|结语|最后的话|尾声/;
const pad2=(index:number)=>String(index+1).padStart(2,'0');

/** H2：左边大号编号 + PART（结语章 /// + LAST），竖线，右边标题 */
export function chapterHeading(S:Styles,inner:string,index:number,conclusion:boolean):string{
  const number=conclusion?'///':pad2(index);const label=conclusion?'LAST':'PART';
  return `<h2 style="${S.chapter}"><span style="${S.chapterIndex}"><span style="${S.chapterNumber}">${leaf(number)}</span><span style="${S.chapterLabel}">${leaf(label)}</span></span>`
    +`<span style="${S.chapterDivider}">${leaf('<br>')}</span><span style="${S.chapterText}">${inner}</span></h2>`;
}

/** 两个以上 H2 时的全文导览：横排卡片，第一张用主色渐变。titles 是纯文本 */
export function tableOfContents(S:Styles,titles:readonly string[],lastIsConclusion:boolean):string{
  const cards=titles.map((title,index)=>{
    const number=lastIsConclusion&&index===titles.length-1?'LAST':`PART ${pad2(index)}`;
    return `<section style="${index===0?S.tocCardActive:S.tocCard}"><span style="${S.tocNumber}">${leaf(number)}</span><span style="${S.tocTitle}">${escapeHtml(title)}</span></section>`;
  }).join('');
  return `<section style="${S.toc}"><p style="${S.tocLabel}">${leaf('INDEX · 全文导览')}</p><section style="${S.tocTrack}">${cards}</section></section>`;
}

/** 顶部卡片要用的信息。avatar：给一个样式，返回头像 <img>（已登记成图片占位）；没有头像时返回空串 */
export interface TopCardInfo {author:string;title:string;avatar:(style:string)=>string}

/** 封面卡标题：转义后 ==强调== 换成主色的字，换行换成 <br>（技能 renderTopCard） */
function cardTitleHtml(S:Styles,title:string):string{
  return escapeHtml(title).replace(/==([^=\n]+)==/g,(_all,word:string)=>`<span style="${S.magazineEmphasis}">${word}</span>`).replace(/\n/g,'<br>');
}

/**
 * 顶部卡片（技能 renderTopCard）：作者名片（有头像用头像，没有用作者名里第一个汉字）或杂志封面卡（标签、两行标题、介绍，底下纯主色品牌条：头像 + 作者名、第二行短信息）；
 * 非摸鱼主题或设成 none 时不加。
 */
export function topCard(S:Styles,info:TopCardInfo):string{
  const t=S.theme;
  if(!t.isMoyu||t.topCard==='none')return '';
  const author=escapeHtml(info.author);
  const label=escapeHtml(t.topCardLabel||`${info.author} · ARTICLE`);
  const bio=escapeHtml(t.authorBio);
  const meta=escapeHtml(t.authorMeta);
  if(t.topCard==='magazine'){
    const titleText=t.topCardTitle||info.title;
    const title=titleText?`<p style="${S.magazineTitle}">${cardTitleHtml(S,titleText)}</p>`:'';
    return `<section style="${S.magazineCard}"><section style="${S.magazineInner}">`
      +`<section style="${S.magazineHead}"><span style="${S.magazineDot}">${leaf('<br>')}</span><span style="${S.magazineLabel}">${label}</span><span style="${S.magazineRule}">${leaf('<br>')}</span><span style="${S.magazineKicker}">FEATURE</span></section>`
      +`${title}<p style="${S.magazineBio}">${bio}</p></section>`
      +`<section style="${S.magazineFoot}"><span style="${S.magazineWho}">${info.avatar(S.magazineAvatar)}<span style="${S.magazineAuthor}">${leaf(author)}</span></span>`
      +`<span style="${S.magazineTag}">${leaf(meta||'LONGFORM · NOTES')}</span></section></section>`;
  }
  const initial=escapeHtml(info.author.match(/[\u3400-\u9fff]/)?.[0]||[...info.author][0]||'文');
  const avatar=info.avatar(S.authorAvatarImg)||`<span style="${S.authorAvatar}">${leaf(initial)}</span>`;
  const metaLine=meta?`<span style="${S.authorMetaLine}">${leaf(meta)}</span>`:'';
  return `<section style="${S.authorCard}">${avatar}`
    +`<span style="${S.authorMeta}"><strong style="${S.authorName}">${leaf(author)}</strong><span style="${S.authorBio}">${leaf(bio)}</span>${metaLine}</span>`
    +`<span style="${S.authorLabel}">${leaf(label)}</span></section>`;
}

/** 小表格转卡片组：每一行一张卡，第一列当卡片标题，其余列是“表头：值” */
export function cardTable(S:Styles,headers:readonly string[],rows:readonly string[][],firstHeaderText:string):string{
  const cards=rows.map((row,index)=>{
    const title=row[0]||escapeHtml(`${firstHeaderText||'项目'} ${index+1}`);
    const details=headers.slice(1).map((header,column)=>`<p style="${S.cardRow}"><span style="${S.cardLabel}">${header}</span><span style="${S.cardValue}">${row[column+1]||'—'}</span></p>`).join('');
    return `<section style="${S.card}"><p style="${S.cardTitle}">${title}</p>${details}</section>`;
  }).join('');
  return `<section style="${S.cardTable}"><section style="${S.cardTrack}">${cards}</section></section>`;
}
