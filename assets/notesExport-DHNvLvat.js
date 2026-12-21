import{s as p}from"./markdownPlain-DoPawjk4.js";function z({chapters:l,cards:s,problems:h,userState:n,wrongQuestions:o}){const k=new Date().toISOString().slice(0,10);let d=0,f=0;const g=["# 「飞触学习」个人技术笔记、课程进度与错题汇总","",`> 导出自「飞触学习」 · 日期：${k}`,""];for(const m of l){const w=`模块 ${m.num} ${m.title}`,y=s.filter(t=>t.chapterId===m.id),B=h.filter(t=>t.chapterId===m.id),$=o.filter(t=>t.chapterId===m.id),r=[];for(const t of y){const i=[];t.anchors.forEach((a,c)=>{const e=`${t.id}-a-${c}`,x=!!n.checkedIds[e],b=(n.customNotes[e]??"").trim();x&&(f+=1),b&&(d+=1),(x||b)&&i.push(`- [${x?"x":" "}] **${p(a.marginNote)}**（出处 ${a.page}）${b?`
  - 个人笔记：${b}`:""}`)}),i.length>0&&r.push(`### 知识卡：${p(t.title)}`,...i,"")}const u=[];for(const t of B){const i=!!n.solvedProblems[t.id],a=(n.problemDrafts[t.id]??"").trim(),c=t.annotationBundle.map(e=>({label:e.note,checked:!!n.checkedIds[e.id],custom:(n.customNotes[e.id]??"").trim()})).filter(e=>e.checked||e.custom);i&&(f+=1),c.forEach(e=>{e.custom&&(d+=1)}),a&&(d+=1),(i||a||c.length>0)&&(u.push(`- [${i?"x":" "}] **${t.sourceBadge} · ${p(t.title)}**`),a&&u.push(`  - 思考草稿：${a}`),c.forEach(e=>{u.push(`  - ${e.checked?"✓ ":""}${p(e.label)}${e.custom?` — 笔记：${e.custom}`:""}`)}))}u.length>0&&r.push("### 评审追问与实战精讲记录",...u,""),$.length>0&&(r.push(`### 错题本待巩固（${$.length} 题）`),$.forEach((t,i)=>{var e;const a=p(t.stemMarkdown).slice(0,140),c=((e=t.answerKeys)==null?void 0:e.join(""))||"见解析";r.push(`${i+1}. **[${t.sourceLabel??t.id} · ${t.type}]** ${a}`),r.push(`   - 参考答案：\`${c}\``),t.answerMarkdown&&r.push(`   - 解析要点：${p(t.answerMarkdown).slice(0,180)}`)}),r.push("")),r.length>0&&g.push(`## ${w}`,"",...r)}return d===0&&f===0&&o.length===0?g.push("暂无已填写的个人笔记、打卡记录或错题。","","提示：在「知识精读」中勾选掌握或填写笔记，或在「在线刷题」中记录错题后，再次点击导出即可自动按模块汇总。"):g.splice(3,0,`- 汇总统计：已打卡/掌握 **${f}** 项 · 个人笔记 **${d}** 条 · 当前错题 **${o.length}** 题`,""),{markdown:g.join(`
`),stats:{notes:d,mastered:f,wrongs:o.length}}}function C(l,s){const h=new Blob([s],{type:"text/markdown;charset=utf-8"}),n=URL.createObjectURL(h),o=document.createElement("a");o.href=n,o.download=l,o.click(),URL.revokeObjectURL(n)}function L(l){const s=o=>o.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"),h=l.split(`
`).map(o=>o.startsWith("# ")?`<h1>${s(o.slice(2))}</h1>`:o.startsWith("## ")?`<h2>${s(o.slice(3))}</h2>`:o.startsWith("### ")?`<h3>${s(o.slice(4))}</h3>`:o.startsWith("> ")?`<blockquote>${s(o.slice(2))}</blockquote>`:o.trim()?`<p>${s(o).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/`([^`]+)`/g,"<code>$1</code>")}</p>`:"").join(`
`),n=window.open("","_blank");n&&(n.document.write(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>飞触学习 · 个人技术笔记与错题汇编</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #1B1A17; line-height: 1.65; max-width: 780px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 18pt; border-bottom: 2px solid #1B1A17; padding-bottom: 6px; margin-bottom: 10px; }
  h2 { font-size: 13pt; border-bottom: 1px solid #999; padding-bottom: 3px; margin-top: 18px; page-break-after: avoid; }
  h3 { font-size: 10.5pt; margin-top: 12px; margin-bottom: 4px; }
  p { margin: 4px 0; font-size: 9.5pt; }
  blockquote { margin: 6px 0 12px; padding: 6px 10px; border-left: 3px solid #1B1A17; background: #F5F2EB; font-size: 9pt; }
  code { font-family: Consolas, monospace; background: #EFECE4; padding: 1px 4px; font-size: 9pt; }
  .bar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; }
  .bar button { padding: 6px 14px; border: 1px solid #1B1A17; background: #1B1A17; color: #fff; cursor: pointer; font-size: 13px; }
  @media print { .bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="bar"><button onclick="window.print()">打印 / 另存为 PDF</button></div>
  ${h}
</body>
</html>`),n.document.close())}export{z as buildPersonalNotesMarkdown,C as downloadMarkdownFile,L as openPrintableNotesWindow};
