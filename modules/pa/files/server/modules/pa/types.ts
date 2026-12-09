// 这个模块里来回传的数据形状。对话记录只取这些元信息，不取正文。

/** “我关注的”里启用的一类：类型库里的定义 + 这份库的文件夹、叫法、确认 */
export type FocusClass = { name: string; folder: string; statuses: string[]; fields: string[]; links: string[]; icon: string; rename: Record<string, string>; confirmed: boolean
  /** “文件怎么认”：几种放法（* 一段一层）；没写就是 <名称>.md 或 <名称>/README.md */
  match?: string[]
  /** “名称取自”：上一级文件夹 / 文件名；没写就是开头的“名称”，没有取文件名（文件夹式的取文件夹名） */
  nameFrom?: string
  /** 状态写在开头的哪个字段（“我关注的”表的“状态字段”，没写是“状态”） */
  statusLocation?: string
  statusField: string
  /** “叫法：<类型>”里的四处正文叫法（往来可以是同目录文件名）。 */
  sections?: Record<string, string>
  /** 每个叫法归哪个阶段（未开始、进行中、已结束；约定 10.2）：默认叫法、“叫法”里换的、“状态对照”里登记的。空的是不分阶段的类（案例） */
  stageOf: Record<string, '未开始' | '进行中' | '已结束'>
  /** 类型库里没有、老板自己登记的一类（约定 11.8）：通用列表和详情 */
  custom?: boolean
  /** 自定义的一类还没写状态对照（只认得三个阶段名）：有对象写了别的状态时，这一类的页面提示去补 */
  needsStatusMap?: boolean
  /** 只记录和展示、不看状态的类：登记里“状态字段”写“不用”（0.11.1） */
  statusOff?: boolean }

export type KbObject = {
  type: string; name: string
  /** 从知识库根目录起的路径（文件夹式的指到 README.md） */
  path: string
  status: string; updated: string; confirm: string; privacy: string
  source: string[]; aliases: string[]; links: string[]; workdirs: string[]
  /** 开头里其余的字段（“列表上显示”点到的从这里取） */
  fields: Record<string, string>
  now: string
  next: { text: string; done: boolean; checkbox?: boolean }[]
  log: { date: string; channel: string; text: string; pending: boolean }[]
  sources: string[]
  logPath?: string | null
  /** 老板自己的写法（开头没写“类型”）：不报缺字段，读不到的小节不显示 */
  own?: boolean
  /** 缺的必填字段 */
  missing: string[]
  /** 写法上要改的（旧写法、不在类型库的类型……），照样能读 */
  warnings: string[]
}

export type Tool = 'codex' | 'claude'
export type SessionWrite = { path: string; action: '新建' | '修改'; at: string }
export type SessionMeta = {
  tool: Tool; sid: string; cwd: string
  title: string; titleFrom: '索引' | '文件' | '桌面版' | '第一句' | ''
  /** 第一句用户消息的摘要（遮过密钥、限长） */
  first: string
  /** 哪个程序开的：Codex Desktop、codex_exec、claude…… */
  origin: string
  /** 对话 = 人开的；子任务 = AI 自己派的；脚本 = 命令行一次性调用 */
  kind: '对话' | '子任务' | '脚本'
  startedAt: string; lastAt: string
  lastRole: 'user' | 'assistant' | ''
  /** 最后一轮开了还没结束（AI 还在做，或者做到一半断了） */
  turnOpen: boolean
  /** 最后一段话像在问人 */
  asks: boolean
  /** 最后一轮是被打断的 */
  aborted: boolean
  /** 人说了几轮 */
  turns: number
  writes: SessionWrite[]
  /** 按本地日期的 token 用量（只有数字） */
  usage?: import('./usage-calc.ts').UsageByDay
  /** Codex 自己记的额度用了多少（最后一条） */
  limits?: import('./usage-calc.ts').CodexLimits | null
}

export type Status = '进行中' | '在等我' | '做完未读' | '做完了' | '没做完' | '未知'
export const STATUSES: Status[] = ['进行中', '在等我', '做完未读', '做完了', '没做完', '未知']
