// 由 scripts/sync-themes.mjs 按 Skill 的 scripts/confirm_ui/themes.json 生成，别直接改这里。
// 工作台能用的配色：设置页的配色列表、命令行 settings-set --theme、接口校验都用这一份；颜色本身在 src/styles/themes.css。

export const THEME_IDS = ["jade","modern-minimal","graphite","vintage-paper","mocha-mousse","solar-dusk","nature","ocean-breeze","starry-night","amethyst-haze","tangerine","bubblegum","retro-arcade","catppuccin","night","cosmic-night"] as const
export type ThemeId = (typeof THEME_IDS)[number]
export const DEFAULT_THEME: ThemeId = "jade"

export type ThemePreset = { id: ThemeId; name: string; en: string; group: string; fit: string; dark: boolean; swatch: string[] }
export const THEME_PRESETS: ThemePreset[] = [
  {
    "id": "jade",
    "name": "松石",
    "en": "Jade",
    "group": "浅色·素净",
    "fit": "米白底、墨绿主色；什么生意都合适（默认）",
    "dark": false,
    "swatch": [
      "#f6f5f0",
      "#2e6b55",
      "#e6efe9",
      "#1f2d27"
    ]
  },
  {
    "id": "modern-minimal",
    "name": "简蓝",
    "en": "Modern Minimal",
    "group": "浅色·素净",
    "fit": "纯白底、亮蓝主色；看数据、做咨询的",
    "dark": false,
    "swatch": [
      "#ffffff",
      "#186df6",
      "#e0f2fe",
      "#333333"
    ]
  },
  {
    "id": "graphite",
    "name": "石墨",
    "en": "Graphite",
    "group": "浅色·素净",
    "fit": "只有黑白灰；不想被颜色打扰、内容优先的",
    "dark": false,
    "swatch": [
      "#f0f0f0",
      "#606060",
      "#c0c0c0",
      "#333333"
    ]
  },
  {
    "id": "vintage-paper",
    "name": "旧纸",
    "en": "Vintage Paper",
    "group": "暖色",
    "fit": "牛皮纸底、木棕主色；茶、手作、民宿、文创",
    "dark": false,
    "swatch": [
      "#f5f1e6",
      "#976d48",
      "#d4c8aa",
      "#4a3f35"
    ]
  },
  {
    "id": "mocha-mousse",
    "name": "摩卡",
    "en": "Mocha Mousse",
    "group": "暖色",
    "fit": "奶咖色；咖啡、烘焙、家居、服装",
    "dark": false,
    "swatch": [
      "#f1f0e5",
      "#966b58",
      "#e4c7b8",
      "#56453f"
    ]
  },
  {
    "id": "solar-dusk",
    "name": "落日",
    "en": "Solar Dusk",
    "group": "暖色",
    "fit": "米白底、焦橙主色；餐饮、农产品、门店",
    "dark": false,
    "swatch": [
      "#fdfbf7",
      "#b45309",
      "#f2daba",
      "#4a3b33"
    ]
  },
  {
    "id": "nature",
    "name": "森林",
    "en": "Nature",
    "group": "冷色",
    "fit": "米白底、森林绿；健康、农业、户外",
    "dark": false,
    "swatch": [
      "#f8f5f0",
      "#2e7d32",
      "#c8e6c9",
      "#3e2723"
    ]
  },
  {
    "id": "ocean-breeze",
    "name": "海风",
    "en": "Ocean Breeze",
    "group": "冷色",
    "fit": "浅蓝底、薄荷绿；清爽，做服务、教育的",
    "dark": false,
    "swatch": [
      "#f0f8ff",
      "#12853e",
      "#d1fae5",
      "#374151"
    ]
  },
  {
    "id": "starry-night",
    "name": "藏青",
    "en": "Starry Night",
    "group": "冷色",
    "fit": "灰蓝底、藏青主色；贸易、制造、看重稳重的",
    "dark": false,
    "swatch": [
      "#f5f7fa",
      "#3a5ba0",
      "#407e95",
      "#1a2238"
    ]
  },
  {
    "id": "amethyst-haze",
    "name": "紫雾",
    "en": "Amethyst Haze",
    "group": "冷色",
    "fit": "雾紫灰；美业、设计、偏柔和的",
    "dark": false,
    "swatch": [
      "#f8f7fa",
      "#7e6da3",
      "#e6a5b8",
      "#3d3c4f"
    ]
  },
  {
    "id": "tangerine",
    "name": "橘子",
    "en": "Tangerine",
    "group": "活泼",
    "fit": "冷灰底配橘红；零售、电商、要醒目的",
    "dark": false,
    "swatch": [
      "#e8ebed",
      "#cf4621",
      "#d6e4f0",
      "#333333"
    ]
  },
  {
    "id": "bubblegum",
    "name": "泡泡糖",
    "en": "Bubblegum",
    "group": "活泼",
    "fit": "粉底粉红、带一点黄；母婴、美妆、潮玩",
    "dark": false,
    "swatch": [
      "#f6e6ee",
      "#cb3b8f",
      "#fbe2a7",
      "#5b5b5b"
    ]
  },
  {
    "id": "retro-arcade",
    "name": "街机",
    "en": "Retro Arcade",
    "group": "活泼",
    "fit": "米黄底、品红主色；做内容、年轻品牌",
    "dark": false,
    "swatch": [
      "#fdf6e3",
      "#d33682",
      "#cb4b16",
      "#073642"
    ]
  },
  {
    "id": "catppuccin",
    "name": "拿铁",
    "en": "Catppuccin Latte",
    "group": "活泼",
    "fit": "浅灰底、亮紫主色；喜欢程序员编辑器配色的",
    "dark": false,
    "swatch": [
      "#eff1f5",
      "#8839ef",
      "#047eb3",
      "#4c4f69"
    ]
  },
  {
    "id": "night",
    "name": "夜墨",
    "en": "Night",
    "group": "深色",
    "fit": "深墨绿；晚上用得多、长时间看屏幕的",
    "dark": true,
    "swatch": [
      "#131a17",
      "#5fae8c",
      "#23362d",
      "#e3ebe4"
    ]
  },
  {
    "id": "cosmic-night",
    "name": "星空",
    "en": "Cosmic Night",
    "group": "深色",
    "fit": "深蓝黑、亮紫主色；喜欢深色、偏科技感的",
    "dark": true,
    "swatch": [
      "#0f0f1a",
      "#a48fff",
      "#303060",
      "#e2e2f5"
    ]
  }
]

/** 以前的配色（2026-12-01 前只有五套）换成了哪一套：老工作台存的旧编号照样能用 */
export const LEGACY_THEMES: Record<string, ThemeId> = {"wood":"vintage-paper","navy":"starry-night","mono":"graphite"}

/** 任何写法 → 一个能用的配色编号：旧编号换成新的，认不出的用默认 */
export function normalizeTheme(id: unknown): ThemeId {
  const s = typeof id === 'string' ? id.trim() : ''
  if ((THEME_IDS as readonly string[]).includes(s)) return s as ThemeId
  return LEGACY_THEMES[s] ?? DEFAULT_THEME
}
/** 认得出（新编号或旧编号）才算；命令行写错了要报出来，不悄悄换成默认 */
export const isThemeId = (id: unknown): boolean => typeof id === 'string' && ((THEME_IDS as readonly string[]).includes(id.trim()) || Object.hasOwn(LEGACY_THEMES, id.trim()))
export const themeName = (id: unknown): string => THEME_PRESETS.find((t) => t.id === normalizeTheme(id))?.name ?? String(id)
