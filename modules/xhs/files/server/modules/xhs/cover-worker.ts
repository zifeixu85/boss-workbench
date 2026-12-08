// 出封面的后台进程：node server/modules/xhs/cover-worker.ts <内容编号> <回复消息编号>。归属：小红书内容模块。
// 网页点“照这个风格出封面”、助理用命令 xhs-cover 都由 cover-gen.ts 起这个进程，跑完一轮就退出；
// 工作台重开、命令行退出都不打断它。停：cover-gen.ts 的 stopCover 按这篇文件夹里的 running.pid 发 SIGTERM。
import { runCover, failCover } from './cover-gen.ts'

const [pieceId, aiId] = process.argv.slice(2)
if (!pieceId || !aiId) {
  process.stderr.write('用法：node server/modules/xhs/cover-worker.ts <内容编号> <回复消息编号>\n')
  process.exit(2)
}
runCover(pieceId, aiId).then(() => process.exit(0), (err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err)
  // 对话里那条“进行中”如实标成出错，不让它挂着
  try { failCover(aiId, `出错：${msg}`) } catch { /* 数据库都打不开就只能留给超时清理 */ }
  process.stderr.write(`出封面出错：${msg}\n`)
  process.exit(1)
})
