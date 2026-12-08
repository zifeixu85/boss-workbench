// 公众号排版格式的形状（数据在 theme-data.ts）。归属：公众号写作模块。

/** 一种排版样式 */
export interface ThemeData {
  name: string; description: string
  background: string; text: string; muted: string; soft: string; border: string; accent: string; code: string
  titleFont: string; bodyFont: string
  /** H2 样式：moyu-chapter / underline / marker / top-rule / boxed / centered / double-rule / brutal / pill / seal / wave / magazine / chalk，其余走默认左色带 */
  h2Variant: string
  h3Variant?: string
  /** 引用样式：moyu-dashed / line / leaf / brutal / panel，其余走默认 */
  quoteVariant: string
  titleAlign: string; radius: string
  /** moyu-green 才有：摸鱼杂志版式（PART 章节、全文导览、顶部卡片、卡片表格、圆形编号） */
  layoutVariant?: string
  highlight?: string; underline?: string; accentSoft?: string
}
/** 摸鱼杂志版的色板：换一整套颜色，不只换标题色 */
export interface Palette { name: string; description: string; accent: string; secondary: string; soft: string; accentSoft: string; underline: string; highlight: string }
/** 代码块配色（只换底色和文字色，不逐词着色） */
export interface CodeTheme {
  name: string; bg: string; fg: string; comment: string; keyword: string; string: string; number: string
  title: string; attr: string; builtIn: string; meta: string; addition: string; deletion: string
}
export interface ThemeDefaults {
  theme: string; codeTheme: string; moyuPalette: string; tableLayout: string; topCard: string
  topCardLabel: string; authorBio: string; author: string
  fontSize: number; lineHeight: number; paragraphSpacing: number; imageRadius: number
  coverPlacement?: string
}

/** 顶部卡片：不加 / 作者名片 / 杂志封面卡 */
export type TopCard = 'none' | 'author' | 'magazine'
/** 表格排法（只对摸鱼杂志版有效）：auto = 2—4 列、1—4 行的小表格转卡片组；table = 一律表格；cards = 一律卡片 */
export type TableLayout = 'auto' | 'table' | 'cards'
/** 封面放哪：none = 不放进正文（只在后台单独设封面，默认）；top = 文章最上面；afterTopCard = 顶部卡片下面；afterFirstParagraph = 正文第一段后面 */
export type CoverPlacement = 'none' | 'top' | 'afterTopCard' | 'afterFirstParagraph'

/** 一篇文章的排版设置（存在 gzh_articles.style，JSON） */
export interface StyleConfig {
  /** 样式编号，默认 moyu-green（摸鱼杂志） */
  theme: string
  /** 摸鱼色板编号 */
  palette?: string
  /** 自定义主色 #rrggbb：给了就按它配一整套 */
  customColor?: string
  codeTheme?: string
  /** 正文字号 14—20 */
  fontSize?: number
  topCard?: TopCard
  tableLayout?: TableLayout
  /** 顶部卡片上的标签（最多 24 字），不给用“作者 · ARTICLE” */
  topCardLabel?: string
  /** 顶部卡片上的一句介绍（最多 48 字） */
  authorBio?: string
  /** 杂志封面卡上的标题（最多 80 字），==强调== 用主色；不给用文章标题 */
  topCardTitle?: string
  /** 顶部卡片的第二行短信息（最多 60 字） */
  authorMeta?: string
  coverPlacement?: CoverPlacement
}

export const DEFAULT_STYLE: StyleConfig = { theme: 'moyu-green' }

/** 选择器用的清单项 */
export interface ThemeInfo { key: string; name: string; note: string; swatch: string; moyu: boolean }
export interface PaletteInfo { key: string; name: string; note: string; swatch: string }
export interface CodeThemeInfo { key: string; name: string }
