import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { automationList, registerAutomation, recordAutomation } from './registry.ts'
export const AUTOMATIONS_HELP = `自动任务（仅登记展示，不配置执行方）
  automations [--json]                         规则、范围、最近运行、异常、下次及关联 Token
  automation-register --file 规则.json         新增或替换登记，实际规则仍到执行方改
  automation-record <编号> --file 运行.json     执行方回报结果，run_key 去重`
export const isAutomationCommand = (args: string[]) => args[0] === 'automations' || args[0]?.startsWith('automation-')
export async function runAutomationsCli(args: string[]) {
  const { positionals: [cmd, id], values: o } = parseArgs({ args, allowPositionals: true, options: { file: { type: 'string' }, json: { type: 'boolean' } } })
  if (cmd === 'automations') {
    const list = await automationList()
    console.log(o.json ? JSON.stringify(list, null, 2) : list.map((x) => `${x.alert ? '需处理 · ' : ''}${x.name}（${x.id}）｜${x.runner}｜${x.schedule}｜${x.status}｜最近 ${x.last?.finished_at || x.last?.started_at || '还没跑过'}｜${x.last?.rows_count ?? '未知'} 条｜下次 ${x.next_run_at || '未登记'}\n  范围：${JSON.stringify(x.scope)}\n  ${x.edit_note}`).join('\n') || '还没有自动任务登记')
    return 0
  }
  if (!o.file) throw new Error('用 --file 指向 JSON 文件（完整规则或运行回报）')
  const data: unknown = JSON.parse(readFileSync(o.file, 'utf8'))
  const result = cmd === 'automation-register' ? registerAutomation(data) : cmd === 'automation-record' && id ? recordAutomation(id, data) : null
  if (!result) throw new Error('使用 automation-register 或 automation-record <编号>')
  console.log(JSON.stringify(result, null, 2)); return 0
}
