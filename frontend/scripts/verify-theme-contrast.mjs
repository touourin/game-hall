import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const css = readFileSync(join(process.cwd(), 'src', 'styles.css'), 'utf8')
function parseHexVariables(block, label) {
  if (!block) throw new Error(`未找到${label}主题变量`)
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)]
      .map(([, name, value]) => [name, value]),
  )
}

const baseVariables = parseHexVariables(
  css.match(/^:root\s*\{([^}]+)\}/)?.[1],
  '默认',
)

const lightVariables = parseHexVariables(
  css.match(/:root\[data-theme="console"\]\s*\{([^}]+)\}/)?.[1],
  '像素掌机',
)

function luminance(hex) {
  const channels = [1, 3, 5]
    .map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((channel) => (
      channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4
    ))
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

function contrast(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

const commonChecks = [
  ['强调色文字', 'accent-contrast', 'accent'],
  ['主操作按钮起点', 'primary-text', 'primary-start'],
  ['主操作按钮终点', 'primary-text', 'primary-end'],
  ['正文', 'text', 'surface-strong'],
  ['辅助文字', 'muted', 'surface-strong'],
  ['页面辅助文字', 'muted', 'bg'],
  ['卡片辅助文字', 'muted', 'surface-primary'],
  ['状态成功', 'green', 'surface-primary'],
  ['状态错误', 'red', 'surface-primary'],
  ['禁用按钮', 'disabled-text', 'disabled-bg-end'],
  ['弹窗辅助文字', 'muted', 'modal-surface'],
  ['强调色', 'accent', 'surface-strong'],
]

function checkTheme(name, variables) {
  return commonChecks.flatMap(([label, foregroundName, backgroundName]) => {
    const foreground = variables[foregroundName]
    const background = variables[backgroundName]
    if (!foreground || !background) return [`${name}的${label}缺少颜色变量`]
    const ratio = contrast(foreground, background)
    return ratio < 4.5 ? [`${name}的${label}对比度 ${ratio.toFixed(2)}:1 低于 4.5:1`] : []
  })
}

const failures = [...checkTheme('月蚀牌局', baseVariables), ...checkTheme('像素掌机', lightVariables)]
if (failures.length) throw new Error(failures.join('，'))
console.log('月蚀牌局与像素掌机主题对比度检查通过')
