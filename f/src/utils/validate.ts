/**
 * 文件：src/utils/validate.ts
 * 分块：工具层 / 客户端预校验
 *
 * 规则来源必须与 b/fun/register.py 的 pydantic Field 保持一致。
 * 客户端校验只是体验优化，服务端仍是唯一裁判。
 */
import type { LoginPayload } from '@/types/auth'

export interface FieldRule {
  minLength?: number
  maxLength?: number
  pattern?: RegExp
  patternMessage?: string
}

export const RULES: Record<keyof LoginPayload, FieldRule> = {
  username: { minLength: 3, maxLength: 20, pattern: /^\S*$/, patternMessage: '用户名不能包含空格' },
  password: { minLength: 6 },
}

const LABELS: Record<keyof LoginPayload, string> = {
  username: '用户名',
  password: '密码',
}

/** 校验单字段，返回错误文案；通过返回空串 */
export function validateField(name: keyof LoginPayload, value: string): string {
  const rule = RULES[name]
  if (!rule) return ''
  if (!value) return `请输入${LABELS[name]}`

  if (rule.minLength && value.length < rule.minLength) {
    return `至少需要 ${rule.minLength} 个字符（当前 ${value.length}）`
  }
  if (rule.maxLength && value.length > rule.maxLength) {
    return `最多 ${rule.maxLength} 个字符（当前 ${value.length}）`
  }
  if (rule.pattern && !rule.pattern.test(value)) {
    return rule.patternMessage || '格式不正确'
  }
  return ''
}

export interface FormCheck {
  valid: boolean
  firstInvalid: keyof LoginPayload | null
  errors: Partial<Record<keyof LoginPayload, string>>
}

/** 校验整张表单 */
export function validateForm(values: LoginPayload): FormCheck {
  const errors: Partial<Record<keyof LoginPayload, string>> = {}
  let firstInvalid: keyof LoginPayload | null = null

  ;(Object.keys(RULES) as (keyof LoginPayload)[]).forEach((name) => {
    const message = validateField(name, (values[name] || '').trim())
    if (message) {
      errors[name] = message
      if (!firstInvalid) firstInvalid = name
    }
  })

  return { valid: !firstInvalid, firstInvalid, errors }
}