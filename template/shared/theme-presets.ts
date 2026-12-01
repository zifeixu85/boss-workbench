// 由 scripts/sync-themes.mjs 按 Skill 的 scripts/confirm_ui/themes.json 生成，别直接改这里。
// 工作台能用的配色：设置页的配色列表、命令行 settings-set --theme、接口校验都用这一份；颜色和样子在 src/styles/themes.css。
// 选哪一套（theme）和浅色还是深色（appearance）是两个独立的设置：任何一套都能切到深色。

export const THEME_IDS = ["jade","wood","default","modern-minimal","amber-minimal","caffeine","catppuccin","nature","ocean-breeze","graphite","clean-slate","mocha-mousse","vintage-paper","soft-pop","mono"] as const
export type ThemeId = (typeof THEME_IDS)[number]
export const DEFAULT_THEME: ThemeId = "jade"
export const APPEARANCES = ['light', 'dark', 'system'] as const
export type Appearance = (typeof APPEARANCES)[number]
export const DEFAULT_APPEARANCE: Appearance = "light"
export const APPEARANCE_NAMES: Record<Appearance, string> = { light: '浅色', dark: '深色', system: '跟随系统' }

export type ThemePreset = { id: ThemeId; name: string; source: string; swatch: string[]; swatchDark: string[] }
export const THEME_PRESETS: ThemePreset[] = [
  {
    "id": "jade",
    "name": "Jade",
    "source": "boss-workbench",
    "swatch": [
      "#f6f5f0",
      "#2e6b55",
      "#e6efe9",
      "#1f2d27"
    ],
    "swatchDark": [
      "#131a17",
      "#5fae8c",
      "#23362d",
      "#e3ebe4"
    ]
  },
  {
    "id": "wood",
    "name": "Wood",
    "source": "boss-workbench",
    "swatch": [
      "#f8f4ec",
      "#8a5a2b",
      "#f3e7d5",
      "#33291f"
    ],
    "swatchDark": [
      "#1a1612",
      "#c9965f",
      "#3a2c1e",
      "#efe6da"
    ]
  },
  {
    "id": "default",
    "name": "Default",
    "source": "tweakcn",
    "swatch": [
      "#ffffff",
      "#171717",
      "#f5f5f5",
      "#0a0a0a"
    ],
    "swatchDark": [
      "#0a0a0a",
      "#e5e5e5",
      "#404040",
      "#fafafa"
    ]
  },
  {
    "id": "modern-minimal",
    "name": "Modern Minimal",
    "source": "tweakcn",
    "swatch": [
      "#ffffff",
      "#186df6",
      "#e0f2fe",
      "#333333"
    ],
    "swatchDark": [
      "#171717",
      "#186df6",
      "#1e3a8a",
      "#e5e5e5"
    ]
  },
  {
    "id": "amber-minimal",
    "name": "Amber Minimal",
    "source": "tweakcn",
    "swatch": [
      "#ffffff",
      "#f59e0b",
      "#fffbeb",
      "#262626"
    ],
    "swatchDark": [
      "#171717",
      "#f59e0b",
      "#92400e",
      "#e5e5e5"
    ]
  },
  {
    "id": "caffeine",
    "name": "Caffeine",
    "source": "tweakcn",
    "swatch": [
      "#f9f9f9",
      "#644a40",
      "#e8e8e8",
      "#202020"
    ],
    "swatchDark": [
      "#111111",
      "#ffe0c2",
      "#2a2a2a",
      "#eeeeee"
    ]
  },
  {
    "id": "catppuccin",
    "name": "Catppuccin",
    "source": "tweakcn",
    "swatch": [
      "#eff1f5",
      "#8839ef",
      "#66d1fb",
      "#4c4f69"
    ],
    "swatchDark": [
      "#181825",
      "#cba6f7",
      "#146675",
      "#cdd6f4"
    ]
  },
  {
    "id": "nature",
    "name": "Nature",
    "source": "tweakcn",
    "swatch": [
      "#f8f5f0",
      "#2e7d32",
      "#c8e6c9",
      "#3e2723"
    ],
    "swatchDark": [
      "#1c2a1f",
      "#4caf50",
      "#317631",
      "#f0ebe5"
    ]
  },
  {
    "id": "ocean-breeze",
    "name": "Ocean Breeze",
    "source": "tweakcn",
    "swatch": [
      "#f0f8ff",
      "#12853e",
      "#d1fae5",
      "#374151"
    ],
    "swatchDark": [
      "#0f172a",
      "#34d399",
      "#374151",
      "#d1d5db"
    ]
  },
  {
    "id": "graphite",
    "name": "Graphite",
    "source": "tweakcn",
    "swatch": [
      "#f0f0f0",
      "#606060",
      "#c0c0c0",
      "#333333"
    ],
    "swatchDark": [
      "#1a1a1a",
      "#a0a0a0",
      "#404040",
      "#d9d9d9"
    ]
  },
  {
    "id": "clean-slate",
    "name": "Clean Slate",
    "source": "tweakcn",
    "swatch": [
      "#f8fafc",
      "#5e61f1",
      "#e0e7ff",
      "#1e293b"
    ],
    "swatchDark": [
      "#0f172a",
      "#818cf8",
      "#374151",
      "#e2e8f0"
    ]
  },
  {
    "id": "mocha-mousse",
    "name": "Mocha Mousse",
    "source": "tweakcn",
    "swatch": [
      "#f1f0e5",
      "#966b58",
      "#e4c7b8",
      "#56453f"
    ],
    "swatchDark": [
      "#2d2521",
      "#c39e88",
      "#78694d",
      "#f1f0e5"
    ]
  },
  {
    "id": "vintage-paper",
    "name": "Vintage Paper",
    "source": "tweakcn",
    "swatch": [
      "#f5f1e6",
      "#976d48",
      "#d4c8aa",
      "#4a3f35"
    ],
    "swatchDark": [
      "#2d2621",
      "#c0a080",
      "#59493e",
      "#ece5d8"
    ]
  },
  {
    "id": "soft-pop",
    "name": "Soft Pop",
    "source": "tweakcn",
    "swatch": [
      "#f7f9f3",
      "#4f46e5",
      "#f59e0b",
      "#000000"
    ],
    "swatchDark": [
      "#000000",
      "#818cf8",
      "#926f03",
      "#ffffff"
    ]
  },
  {
    "id": "mono",
    "name": "Mono",
    "source": "tweakcn",
    "swatch": [
      "#ffffff",
      "#737373",
      "#f5f5f5",
      "#0a0a0a"
    ],
    "swatchDark": [
      "#0a0a0a",
      "#737373",
      "#404040",
      "#fafafa"
    ]
  }
]

/** 以前的配色编号换成了哪一套（2026-12-01 前的五套、0.5.14 的十六套）；以前单独一项的深色（夜墨、星空）换成“某一套 + 深色” */
export const LEGACY_THEMES: Record<string, { theme: ThemeId; appearance?: Appearance }> = {"night":{"theme":"jade","appearance":"dark"},"navy":{"theme":"modern-minimal"},"solar-dusk":{"theme":"amber-minimal"},"starry-night":{"theme":"modern-minimal"},"amethyst-haze":{"theme":"catppuccin"},"tangerine":{"theme":"amber-minimal"},"bubblegum":{"theme":"soft-pop"},"retro-arcade":{"theme":"vintage-paper"},"cosmic-night":{"theme":"default","appearance":"dark"}}

/** 任何写法 → 一个能用的配色编号：旧编号换成新的，认不出的用默认 */
export function normalizeTheme(id: unknown): ThemeId {
  const s = typeof id === 'string' ? id.trim() : ''
  if ((THEME_IDS as readonly string[]).includes(s)) return s as ThemeId
  return LEGACY_THEMES[s]?.theme ?? DEFAULT_THEME
}
/** 旧编号本身带着深色（夜墨这类）：换算时一起换成深色 */
export const legacyAppearance = (id: unknown): Appearance | undefined => (typeof id === 'string' ? LEGACY_THEMES[id.trim()]?.appearance : undefined)
/** 浅色、深色、跟随系统；认不出的用默认（浅色） */
export const normalizeAppearance = (v: unknown): Appearance => ((APPEARANCES as readonly string[]).includes(String(v)) ? (v as Appearance) : DEFAULT_APPEARANCE)
/** 认得出（新编号或旧编号）才算；命令行写错了要报出来，不悄悄换成默认 */
export const isThemeId = (id: unknown): boolean => typeof id === 'string' && ((THEME_IDS as readonly string[]).includes(id.trim()) || Object.hasOwn(LEGACY_THEMES, id.trim()))
export const themeName = (id: unknown): string => THEME_PRESETS.find((t) => t.id === normalizeTheme(id))?.name ?? String(id)
