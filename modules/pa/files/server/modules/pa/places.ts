import { ROOT } from '../../db.ts'
import { kbRegistration } from '../../services/kb.ts'
import { readPositions } from '../../../scripts/kb-check.mjs'

export { ROOT_PROFILE as PROFILE_FILE, OLD_PROFILE } from '../../../scripts/registration.mjs'


/** 找到的档案：路径和全文；都没有是 null */
export function profileFile() {
  const source = kbRegistration()
  return source.path ? { ...source, path: source.path } : null
}

/** 七个位置：关于我、你是谁这一页、助理、报告、原件、收件箱、往来记录（写不进原文件时放这） */
export function places(): Record<string, string> {
  try { return readPositions(profileFile()?.text ?? '', ROOT) } catch { return readPositions('') }
}
