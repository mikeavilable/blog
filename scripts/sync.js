/**
 * Obsidian Vault → Quartz Blog 同步脚本
 *
 * 用法：node scripts/sync.js
 *
 * 功能：
 * 1. 扫描 vault 中所有 .md 文件
 * 2. 找到 frontmatter 中 publish: true 的笔记
 * 3. 复制笔记到 blog/content/，保留目录结构
 * 4. 复制笔记中引用的图片（![[...]]）到 content/ 对应位置
 * 5. 删除不再发布的旧文件
 */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

// ============ 配置区 ============
const VAULT_ROOT = "D:/obsidian_vault/神舆"
const BLOG_CONTENT = "D:/blog/content"
const IMAGE_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".pdf",
])

// 不扫描的目录
const SKIP_DIRS = new Set([
  ".obsidian", ".claude", ".claudian", ".sync", ".git",
  "node_modules", ".trash", "99垃圾桶",
])

// ============ 工具函数 ============

/** 解析 YAML frontmatter，返回 { data: {...}, body: "..." } */
function parseFrontmatter(raw) {
  if (!raw.startsWith("---")) return { data: {}, body: raw }

  const secondDelim = raw.indexOf("---", 3)
  if (secondDelim === -1) return { data: {}, body: raw }

  const fmBlock = raw.slice(3, secondDelim)
  const body = raw.slice(secondDelim + 3)
  const data = {}

  let currentKey = null
  for (const line of fmBlock.split("\n")) {
    // 数组项（两空格缩进 + 连字符）
    const arrayMatch = line.match(/^  - (.+)$/)
    if (arrayMatch && currentKey) {
      if (!Array.isArray(data[currentKey])) data[currentKey] = []
      let val = arrayMatch[1].trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
        val = val.slice(1, -1)
      data[currentKey].push(val)
      continue
    }

    currentKey = null
    const colonIdx = line.indexOf(":")
    if (colonIdx === -1) continue

    const key = line.slice(0, colonIdx).trim()
    let value = line.slice(colonIdx + 1).trim()

    if (value === "") {
      currentKey = key
      continue
    }

    if (value === "true") value = true
    else if (value === "false") value = false
    else if (/^-?\d+(\.\d+)?$/.test(value)) value = Number(value)
    else if ((value.startsWith('"') && value.endsWith('"')) ||
             (value.startsWith("'") && value.endsWith("'")))
      value = value.slice(1, -1)

    data[key] = value
    currentKey = null
  }

  return { data, body }
}

/** 递归扫描目录，返回所有 .md 文件的绝对路径 */
function walkDir(dir, fileList = []) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch { return fileList }

  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkDir(full, fileList)
    } else if (entry.name.endsWith(".md")) {
      fileList.push(full)
    }
  }
  return fileList
}

/** 提取 Markdown 中 ![[...]] 的引用路径 */
function extractWikiEmbeds(markdown) {
  const refs = []
  const regex = /!\[\[([^\]]+)\]\]/g
  let match
  while ((match = regex.exec(markdown)) !== null) {
    refs.push(match[1])
  }
  return refs
}

/** 判断 wiki 引用是否为图片 */
function isImageRef(ref) {
  const ext = path.extname(ref).toLowerCase()
  if (IMAGE_EXTENSIONS.has(ext)) return true
  if (!ext) return false
  return IMAGE_EXTENSIONS.has(ext)
}

/** 在 vault 中找到引用的图片文件 */
function resolveImageRef(ref, noteVaultDir) {
  // 1. 完整路径（从 vault 根）
  const fullPath = path.join(VAULT_ROOT, ref)
  if (fs.existsSync(fullPath)) return fullPath

  // 2. 相对路径（相对于笔记所在目录）
  const relPath = path.join(noteVaultDir, ref)
  if (fs.existsSync(relPath)) return relPath

  // 3. 尝试附件目录
  const attachPath = path.join(VAULT_ROOT, "98工具箱", "附件", path.basename(ref))
  if (fs.existsSync(attachPath)) return attachPath

  return null
}

/** 确保目标目录存在 */
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
}

// ============ 主逻辑 ============

function main() {
  console.log("🔍 扫描 vault 中 publish: true 的笔记...")
  console.log(`   Vault: ${VAULT_ROOT}`)
  console.log(`   Blog content: ${BLOG_CONTENT}\n`)

  const allFiles = walkDir(VAULT_ROOT)
  console.log(`   找到 ${allFiles.length} 个 .md 文件`)

  // 筛选 publish: true 的笔记
  const published = []
  for (const filePath of allFiles) {
    const raw = fs.readFileSync(filePath, "utf-8")
    const { data, body } = parseFrontmatter(raw)

    if (data.publish === true) {
      const relPath = path.relative(VAULT_ROOT, filePath)
      const noteDir = path.dirname(filePath)
      const embeds = extractWikiEmbeds(body)
      const images = embeds
        .filter(isImageRef)
        .map(ref => resolveImageRef(ref, noteDir))
        .filter(Boolean)

      published.push({ vaultPath: filePath, relPath, data, body, raw, images })
    }
  }

  console.log(`   其中 ${published.length} 篇标记为 publish: true\n`)

  if (published.length === 0) {
    console.log("⚠️  没有找到需要发布的笔记。在任意笔记的 frontmatter 中添加 publish: true 即可。")
    return
  }

  // 清理旧内容
  console.log("🧹 清理旧内容...")
  function cleanDir(dir) {
    let entries
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) }
    catch { return }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        cleanDir(full)
        try {
          const remaining = fs.readdirSync(full)
          if (remaining.length === 0) fs.rmdirSync(full)
        } catch {}
      } else {
        if (entry.name !== ".gitkeep") fs.unlinkSync(full)
      }
    }
  }
  cleanDir(BLOG_CONTENT)
  ensureDir(BLOG_CONTENT)

  // 复制笔记
  console.log("📝 复制笔记...")
  const copiedNotes = []
  for (const note of published) {
    const destPath = path.join(BLOG_CONTENT, note.relPath)
    ensureDir(path.dirname(destPath))

    // 重建 frontmatter（去掉 publish 字段）
    const fmLines = []
    for (const [key, value] of Object.entries(note.data)) {
      if (key === "publish") continue
      if (Array.isArray(value)) {
        fmLines.push(`${key}:`)
        for (const item of value) fmLines.push(`  - ${item}`)
      } else if (typeof value === "string" && value.includes(":")) {
        fmLines.push(`${key}: "${value}"`)
      } else {
        fmLines.push(`${key}: ${value}`)
      }
    }

    const newBody = note.raw.slice(
      note.raw.indexOf("---", 3) + 3
    )
    const cleanContent = `---\n${fmLines.join("\n")}\n---${newBody}`

    fs.writeFileSync(destPath, cleanContent, "utf-8")
    console.log(`   ✅ ${note.relPath}`)
    copiedNotes.push(note)
  }

  // 复制引用的图片
  console.log("\n🖼️  复制图片...")
  const copiedImages = new Set()
  for (const note of published) {
    for (const imgPath of note.images) {
      if (copiedImages.has(imgPath)) continue
      copiedImages.add(imgPath)

      const imgRel = path.relative(VAULT_ROOT, imgPath)
      const destImg = path.join(BLOG_CONTENT, imgRel)
      ensureDir(path.dirname(destImg))
      fs.copyFileSync(imgPath, destImg)
      console.log(`   🖼️  ${imgRel}`)
    }
  }

  // 生成索引页
  console.log("\n📋 生成索引页...")
  const indexContent = generateIndex(published)
  fs.writeFileSync(path.join(BLOG_CONTENT, "index.md"), indexContent, "utf-8")
  console.log("   ✅ index.md")

  // 汇总
  console.log("\n" + "=".repeat(50))
  console.log(`✨ 同步完成！`)
  console.log(`   笔记: ${copiedNotes.length} 篇`)
  console.log(`   图片: ${copiedImages.size} 个`)
  console.log(`   输出: ${BLOG_CONTENT}`)
  console.log("=".repeat(50))
}

/** 生成博客首页索引 */
function generateIndex(published) {
  const lines = [
    "---",
    "title: 博客首页",
    "---",
    "",
    "# Mike's Blog",
    "",
    "欢迎来到我的博客！这里是我从 Obsidian 知识库中精选发布的笔记。",
    "",
    "## 文章列表",
    "",
  ]

  // 按文件夹分组
  const grouped = {}
  for (const note of published) {
    const folder = path.dirname(note.relPath)
    if (!grouped[folder]) grouped[folder] = []
    grouped[folder].push(note)
  }

  const folders = Object.keys(grouped).sort()
  for (const folder of folders) {
    if (folder === ".") continue
    lines.push(`### ${folder}`)
    lines.push("")
    for (const note of grouped[folder]) {
      const name = path.basename(note.relPath, ".md")
      const title = note.data.title || name
      const slug = note.relPath.replace(/\\/g, "/").replace(/\.md$/, "")
      lines.push(`- [[${slug}|${title}]]`)
    }
    lines.push("")
  }

  if (grouped["."]) {
    lines.push("### 其他")
    lines.push("")
    for (const note of grouped["."]) {
      const name = path.basename(note.relPath, ".md")
      const title = note.data.title || name
      const slug = note.relPath.replace(/\\/g, "/").replace(/\.md$/, "")
      lines.push(`- [[${slug}|${title}]]`)
    }
    lines.push("")
  }

  return lines.join("\n")
}

// ============ 执行 ============
main()
