// 内置封面风格（方案 A，A梦 2026-12-08 定）：选一种风格 → 本机 Codex 照着样张整张生成封面（字也画进图里，才有艺术字效果）。
// 20 种都留，推荐的 11 种排前面；样张是我们自己用 Codex 生成的（public/xhs-cover-styles/NN.jpg），人物都是虚构的。
// 网页（选风格、缩略图）和服务端（拼出图说明）共用这一份。归属：小红书内容模块。

export type CoverStyle = {
  /** 编号 01—20，也是样张文件名 */
  id: string
  name: string
  /** 推荐：排前面 */
  pick: boolean
  /** 适合写什么 */
  fit: string
  /** 版式：画面里有哪些字、放哪（给 Codex 排字用） */
  layout: string
  /** 能上传什么照片（空 = 不用照片） */
  photo: string
  /** 画面里有人物：没上传照片时要换一张和样张不同的脸 */
  person: boolean
}

export const COVER_STYLES: readonly CoverStyle[] = [
  { id: '01', name: '黑黄撞色大字', pick: true, fit: '避坑、警示、反常识观点', layout: '顶部大标题（其中两三个关键字用红底白字突出）；中间三条斜切横幅，每条一个序号和一句短要点，配一个小图标；右下角一个小标签', photo: '', person: false },
  { id: '02', name: '手账大数字', pick: true, fit: '干货清单、“N 天 / N 个方法”、教程合集', layout: '一个占画面约三分之一的大数字；数字下方压着标题的其余部分；底部一条小标签', photo: '', person: false },
  { id: '03', name: '改前改后对比', pick: true, fit: '对比测评、改造前后、新旧做法', layout: '左上小标签；顶部“改前 VS 改后”这类对比大字；下面一条横幅写一句结论；左边一张灰暗杂乱的旧样子、右边一张清爽的新样子，下方 ✗ 和 ✓', photo: '改前、改后两张图', person: false },
  { id: '04', name: '口碑截图', pick: true, fit: '顾客好评、案例反馈、问答', layout: '左上小标签；顶部两行大字；下面一条横幅；再下面 2—3 张斜着叠的仿真聊天截图（顾客一句、店主回一句，头像打码），红笔圈出一句重点', photo: '真实聊天截图（头像会打码）', person: false },
  { id: '05', name: '留白静物', pick: true, fit: '个人故事、情绪、生活方式、节气', layout: '大面积留白；一块半透明白卡上竖排宋体大字，旁边小一号竖排一句副标题；画面一角一件静物', photo: '产品照', person: false },
  { id: '06', name: '手绘知识卡', pick: true, fit: '干货清单、工具推荐、合集', layout: '顶部大标题；中间一个小图标引出三栏，每栏一个分类小标题和两三个带线稿小图标的词', photo: '', person: false },
  { id: '07', name: '轻复古拼贴', pick: true, fit: '知识科普、概念解释、入门教程', layout: '上方粗黑大标题配手绘下划线，旁边一个黄色小标签；中间一件剪贴画风格的主体物', photo: '主体物照片', person: false },
  { id: '08', name: '提问大字', pick: true, fit: '提问式标题、“你是不是也…”、科普辨析', layout: '毛笔感大字分三四行左右错落（一个问句）；右下一个大问号；左下一个托腮思考的人物半身，字和人不重叠', photo: '人物照', person: true },
  { id: '09', name: '上图下色块', pick: true, fit: '个人经历、创业故事、转变', layout: '上方约 60% 是人物或店内照片，顶部压一行彩色超粗大字；下方 40% 深色色块，两行白字和一排三个小标签', photo: '人物或店内照', person: true },
  { id: '10', name: '深色观点', pick: true, fit: '行业判断、观点输出、老板说', layout: '上半部分两行金属质感大字；下面三条半透明信息条，每条一句短观点、关键词用金色；一侧一位老板半身像', photo: '人物照', person: true },
  { id: '11', name: '实拍白描边', pick: true, fit: '探店、Vlog、新品到店、出游', layout: '背景一张实拍感场景照；前景一件主体物带粗白描边；左上一个手帐贴纸小标签；中上部超大圆润描边标题；右下一个胶带贴纸写两三个字', photo: '产品照', person: false },
  { id: '12', name: '黑板总结', pick: false, fit: '学习总结、教程大纲', layout: '顶部粉笔大标题（四个字用粉笔框圈起来）和一行小字；中间几个彩色粉笔小格，每格一个简笔图标和两行字；下方一条箭头时间轴；右下一个小清单框', photo: '', person: false },
  { id: '13', name: '复古画报', pick: false, fit: '合集、排行、怀旧', layout: '上方一条横幅飘带写标题；下方超大复古衬线字（如 TOP 5）；中间一幅复古版画风格插画', photo: '', person: false },
  { id: '14', name: '数据成绩单', pick: false, fit: '数据复盘、成果晒单', layout: '顶部小标签；超粗大标题（关键数字亮色突出）；一条横幅；下面一块斜放的数据面板：四个数据格、一张折线图、一个环形图、一张热销小表；手绘圈出两个关键数', photo: '后台数据截图', person: false },
  { id: '15', name: '撕纸蓝绿教程', pick: false, fit: '工具教学、实用干货', layout: '中上部一大块钴蓝撕纸，上面两行白色超粗大字；右下一块薄荷绿撕纸写一个关键词；旁边一件主体物和几个手绘箭头', photo: '产品照', person: false },
  { id: '16', name: '瑞士网格', pick: false, fit: '测评、数据、教程', layout: '左上一个粗体小编号；左侧两行超粗无衬线大字；一条通栏细线下三个小栏目字；右下一块安全橙矩形里一个简洁剪影', photo: '', person: false },
  { id: '17', name: '综艺手绘描边', pick: false, fit: '活动、探店、趣味分享', layout: '顶部黄底黑色超粗大字一句；画面中央一个人物，外轮廓一圈亮黄马克笔描边；旁边播放按钮、手绘箭头和小星星', photo: '人物照', person: true },
  { id: '18', name: '顶字底横幅', pick: false, fit: '经验分享、个人故事', layout: '顶部亮黄超粗大字两行，压在人物头顶上方；中间一位人物在店门口或场景里；底部一条粉色横幅写一句副标题', photo: '人物照', person: true },
  { id: '19', name: '粉色杂志拼贴', pick: false, fit: '个人品牌、审美、经验', layout: '上方黑色巨型粗体标题两行，旁边粉色手写体强调两个字；中间拼贴：人物抠图（白边）、撕纸、三块色卡、透明胶带、一张小物件照片', photo: '人物照', person: true },
  { id: '20', name: '电影感三段', pick: false, fit: '生活方式、Vlog、一天的店', layout: '上中下三格电影宽银幕画面；中间一格上方横跨一行衬线体标题，下面一行英文小字', photo: '三张场景照', person: false },
]

/** 封面上能放几个字：太多了图里容易错字，也挤 */
export const COVER_TEXT_MAX = 40
/** 一次最多垫几张自己的照片 */
export const COVER_PHOTO_MAX = 3
/** 补充提示最多几个字 */
export const COVER_EXTRA_MAX = 300

export const coverStyle = (id: unknown): CoverStyle | undefined => COVER_STYLES.find((s) => s.id === id)
/** 样张在网页上的地址（public/ 里的文件） */
export const coverSampleUrl = (id: string) => `/xhs-cover-styles/${id}.jpg`
