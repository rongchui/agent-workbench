/**
 * 文件：src/utils/greeting.ts
 * 分块：工具层 / 问候语
 * 职责：根据本地时间生成问候语，页面不各自写 if (hour < 12)。
 */
export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour < 5) return '夜深了'
  if (hour < 9) return '早上好'
  if (hour < 12) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}