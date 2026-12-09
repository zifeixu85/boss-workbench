// 大客户管理模块的命令（server/cli.ts 把 accounts 和 accounts- 开头的转到这里）。
// 读的：accounts、accounts-stuck、accounts-who；写的：accounts-owner、accounts-waiting、accounts-key（都要写原因，留痕）。
import { parseArgs } from 'node:util'
import type { ModuleCli } from '../../module-types.ts'
import { BadRequest } from '../../services/common.ts'
import { setKey, setOwner, setWaiting, stuck, stuckLines, whoOf } from './service.ts'

const HELP = `  accounts [--json]                      大客户一览：在跟几家、每家现在该谁动（同 accounts-stuck）
  accounts-stuck [--json]                按人列出卡着的大客户：该老板动的、该团队里谁动的、在等对方的；每家带下一步、约的日子、快到期的承诺
  accounts-who <客户>                    这家的负责人、在等谁、是不是大客户
  accounts-owner <客户> <人> --reason 原因      改负责人（写“我”或老板的称呼 = 老板自己）
  accounts-waiting <客户> <对方|人名|none> --reason 原因   标在等谁（none = 没在等，该负责人动）
  accounts-key <客户> <on|off> --reason 原因    把一位联系人标成大客户，或取消（只是标记，资料和往来不动）`

export const accountsCli: ModuleCli = {
  help: HELP,
  run: (argv) => {
    const { values: o, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { json: { type: 'boolean' }, reason: { type: 'string' } } })
    const [cmd, a, b] = positionals
    const out = (data: unknown, t: string) => console.log(o.json ? JSON.stringify(data, null, 2) : t)
    const need = (v: string | undefined, what: string) => { if (!v) throw new BadRequest(`要写${what}。用法：\n${HELP}`); return v }
    switch (cmd) {
      case 'accounts':
      case 'accounts-stuck': {
        const s = stuck()
        out(s, s.total ? [`大客户 · ${s.day}：在跟 ${s.total} 家`, ...stuckLines(s)].join('\n') : '还没有标成大客户的联系人。标一位：accounts-key <客户> on --reason "为什么"')
        return 0
      }
      case 'accounts-who': { const w = whoOf(need(a, '客户名字')); out(w, `${w.name}：负责人 ${w.owner ?? w.boss}；${w.waiting_on ? `在等${w.waiting_on}` : '没在等谁（该负责人动）'}；${w.key_account ? '是大客户' : '不是大客户'}`); return 0 }
      case 'accounts-owner': { const r = setOwner(need(a, '客户名字'), { owner: need(b, '负责人'), reason: o.reason }, 'Codex'); out(r, `${r.name}的负责人改成${r.owner}了`); return 0 }
      case 'accounts-waiting': { const r = setWaiting(need(a, '客户名字'), { waiting_on: need(b, '在等谁（对方、人名或 none）'), reason: o.reason }, 'Codex'); out(r, r.waiting_on ? `${r.name}标成在等${r.waiting_on}了` : `${r.name}不再标“在等”，该负责人动`); return 0 }
      case 'accounts-key': { const r = setKey(need(a, '客户名字'), { on: need(b, 'on 或 off'), reason: o.reason }, 'Codex'); out(r, `${r.name}${r.key_account ? '标成大客户了' : '不再算大客户'}`); return 0 }
      default: throw new BadRequest(`没有 ${cmd} 这个命令。大客户管理的命令：\n${HELP}`)
    }
  },
}
