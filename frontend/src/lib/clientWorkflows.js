import { legalDataset } from '@/data/legalDataset'
import { getIndianKanoonApiToken, resolveActiveAiConfig } from '@/lib/aiKeyStore'
import { computeDynamicMaxTokens, reduceMaxTokens, shouldRetryWithLowerMaxTokens } from '@/lib/tokenBudget'

const DOC_STORAGE_KEY = 'lumina_local_knowledge_docs_v1'
const MONTHS = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
}

const OUTCOME_COLORS = {
  Allowance: '#4F46E5',
  Dismissal: '#E11D48',
  Settlement: '#94A3B8',
}
const MAX_DOC_TEXT_LENGTH = 24000

let pdfjsLoaderPromise

async function loadPdfjs() {
  if (!pdfjsLoaderPromise) {
    pdfjsLoaderPromise = Promise.all([
      import('pdfjs-dist/build/pdf.mjs'),
      import('pdfjs-dist/build/pdf.worker.mjs?url'),
    ]).then(([pdfjs, workerModule]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default
      return pdfjs
    })
  }

  return pdfjsLoaderPromise
}

function normalizeText(text = '') {
  return String(text).replace(/\s+/g, ' ').trim()
}

function tokenize(text = '') {
  return normalizeText(text.toLowerCase())
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1)
}

function unique(items) {
  return [...new Set(items.filter(Boolean))]
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function overlapScore(queryText, candidateText, keywords = []) {
  const queryTokens = tokenize(queryText)
  const candidateTokens = new Set([...tokenize(candidateText), ...keywords.map((item) => item.toLowerCase())])
  if (!queryTokens.length || !candidateTokens.size) return 0

  let score = 0
  queryTokens.forEach((token) => {
    if (candidateTokens.has(token)) score += token.length > 6 ? 2.5 : 1.2
  })
  return score
}

function formatDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(dateString, offset) {
  const date = new Date(`${dateString}T00:00:00`)
  date.setDate(date.getDate() + offset)
  return date
}

function daysBetween(fromDate, toDate) {
  const from = new Date(`${fromDate}T00:00:00`)
  const to = new Date(`${toDate}T00:00:00`)
  return Math.round((to - from) / 86400000)
}

function inferCourt(text = '') {
  const lower = text.toLowerCase()
  if (lower.includes('supreme court')) return 'Supreme Court of India'
  if (lower.includes('delhi high court')) return 'Delhi High Court'
  if (lower.includes('bombay high court')) return 'Bombay High Court'
  if (lower.includes('madras high court')) return 'Madras High Court'
  if (lower.includes('nclt')) return 'National Company Law Tribunal'
  return ''
}

function inferSections(text = '') {
  return unique([
    ...(text.match(/section\s+\d+[a-z-]*/gi) || []),
    ...(text.match(/order\s+[a-z0-9-]+/gi) || []),
  ]).slice(0, 4)
}

function inferActs(text = '') {
  const matches = legalDataset
    .map((entry) => ({
      title: entry.law_reference,
      score: overlapScore(text, `${entry.title} ${entry.law_reference}`, entry.keywords),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.title)
  return unique(matches)
}

function inferCategory(text = '') {
  const match = legalDataset
    .map((entry) => ({
      category: entry.category,
      score: overlapScore(text, `${entry.title} ${entry.description}`, entry.keywords),
    }))
    .sort((a, b) => b.score - a.score)[0]
  return match && match.score > 0 ? match.category : 'General Legal Research'
}

function safeStorageRead() {
  try {
    return JSON.parse(localStorage.getItem(DOC_STORAGE_KEY) || '[]')
  } catch {
    return []
  }
}

function safeStorageWrite(value) {
  localStorage.setItem(DOC_STORAGE_KEY, JSON.stringify(value))
}

function buildDocumentTags(fileName, extractedText) {
  const combined = `${fileName} ${extractedText}`
  return {
    type: /judg|order|petition|appeal/i.test(fileName) ? 'Case File' : /agreement|contract|lease/i.test(fileName) ? 'Contract Pack' : 'Knowledge Note',
    court: inferCourt(combined),
    acts: inferActs(combined),
    sections: inferSections(combined),
    category: inferCategory(combined),
  }
}

async function extractPdfText(file) {
  const { getDocument } = await loadPdfjs()
  const buffer = await file.arrayBuffer()
  const loadingTask = getDocument({ data: new Uint8Array(buffer) })
  const pdf = await loadingTask.promise
  const pageTexts = []

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const textContent = await page.getTextContent()
    const pageText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    pageTexts.push(pageText)

    if (normalizeText(pageTexts.join(' ')).length >= MAX_DOC_TEXT_LENGTH) break
  }

  return normalizeText(pageTexts.join(' ')).slice(0, MAX_DOC_TEXT_LENGTH)
}

async function extractFileText(file) {
  const lowerName = file.name.toLowerCase()
  try {
    if (/\.(txt|md|csv|json)$/i.test(lowerName)) {
      return normalizeText(await file.text()).slice(0, MAX_DOC_TEXT_LENGTH)
    }

    if (/\.pdf$/i.test(lowerName)) {
      return await extractPdfText(file)
    }

    const buffer = await file.arrayBuffer()
    const decoded = new TextDecoder('latin1').decode(new Uint8Array(buffer))
    const printableChunks = decoded.match(/[A-Za-z][A-Za-z0-9 ,.;:()'"/\-]{20,}/g) || []
    return normalizeText(printableChunks.join(' ')).slice(0, MAX_DOC_TEXT_LENGTH)
  } catch {
    return ''
  }
}

export function getStoredKnowledgeDocs() {
  return safeStorageRead()
}

export function removeStoredKnowledgeDoc(id) {
  const next = safeStorageRead().filter((doc) => doc.id !== id)
  safeStorageWrite(next)
  return next
}

export async function ingestKnowledgeFiles(files) {
  const created = await Promise.all(
    files.map(async (file) => {
      const extractedText = await extractFileText(file)
      const excerpt = extractedText
        ? extractedText.slice(0, 600)
        : 'Text preview was not extractable in-browser, but the file is stored locally for reference.'

      return {
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
        addedAt: new Date().toISOString(),
        excerpt,
        extractedText,
        tags: buildDocumentTags(file.name, extractedText),
        extractionStatus: extractedText ? (file.name.toLowerCase().endsWith('.pdf') ? 'pdf_text' : 'text') : 'metadata_only',
      }
    })
  )

  const next = [...created, ...safeStorageRead()].slice(0, 100)
  safeStorageWrite(next)
  return created
}


function mapIndianKanoonDocs(data, query) {
  const docs = Array.isArray(data) ? data : (data.docs || [])
  return docs.map((doc, index) => ({
    id: `ik_${doc.tid || index}`,
    title: doc.title,
    summary: doc.headline || 'Live Indian Kanoon match',
    lawReference: 'Indian Kanoon live search',
    authority: doc.docsource || 'Indian Kanoon',
    keywords: tokenize(`${doc.title} ${doc.headline}`),
    tags: unique(['Indian Kanoon', doc.docsource, doc.publishdate].filter(Boolean)),
    sourceType: 'indian_kanoon',
    score: overlapScore(query, `${doc.title} ${doc.headline}`),
    court: doc.docsource || 'Indian Kanoon',
    year: Number(String(doc.publishdate || '').slice(0, 4)) || new Date().getFullYear(),
    tid: doc.tid,
    match: clamp(Math.round(64 + overlapScore(query, `${doc.title} ${doc.headline}`) * 5 - index * 2), 55, 98),
  }))
}

async function fetchIndianKanoonMatches(query) {
  const browserToken = getIndianKanoonApiToken()
  
  // Clean query for higher relevance
  const stopWords = new Set(['the', 'and', 'was', 'were', 'that', 'with', 'from', 'they', 'case', 'court'])
  const cleanQuery = query.toLowerCase().split(/\s+/).filter(w => w.length > 3 && !stopWords.has(w)).slice(0, 10).join(' ')
  const finalQuery = cleanQuery || query

  if (browserToken) {
    try {
      const params = new URLSearchParams({
        formInput: finalQuery,
        pagenum: '0',
      })
      const response = await fetch(`https://api.indiankanoon.org/search/?${params.toString()}`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${browserToken}`,
          Accept: 'application/json',
        },
      })
      if (response.ok) {
        const data = await response.json()
        const docs = mapIndianKanoonDocs(data, query)
        if (docs.length) return docs
      }
    } catch {
      // Browser-origin requests may be blocked; fall back to server proxy when available.
    }
  }

  try {
    const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'
    let response = await fetch(`${API_BASE}/api/kanoon/search?q=${encodeURIComponent(finalQuery)}`)
    if (!response.ok) return []
    let data = await response.json()
    
    // Fallback 1: Broaden search
    if ((!data || (Array.isArray(data) && data.length === 0)) && cleanQuery.split(' ').length > 2) {
      const broadQuery = cleanQuery.split(' ').slice(0, 3).join(' ')
      response = await fetch(`${API_BASE}/api/kanoon/search?q=${encodeURIComponent(broadQuery)}`)
      if (response.ok) data = await response.json()
    }
    
    // Fallback 2: Thematic search
    if (!data || (Array.isArray(data) && data.length === 0)) {
      const topics = ['murder', 'rape', 'bail', 'eviction', 'theft', 'cheating', 'fraud']
      const foundTopics = query.toLowerCase().split(/\s+/).filter(w => topics.includes(w))
      if (foundTopics.length) {
        response = await fetch(`${API_BASE}/api/kanoon/search?q=${encodeURIComponent(foundTopics.join(' '))}`)
        if (response.ok) data = await response.json()
      }
    }
    
    return mapIndianKanoonDocs(data, query)
  } catch {
    return []
  }
}

function getKnowledgeMatches(query, limit = 6) {
  const storedDocs = getStoredKnowledgeDocs().map((doc) => {
    const searchableText = doc.extractedText || doc.excerpt || ''
    const score = overlapScore(query, `${doc.name} ${searchableText} ${doc.tags.category} ${(doc.tags.acts || []).join(' ')} ${(doc.tags.sections || []).join(' ')}`)
    return {
      id: doc.id,
      title: doc.name,
      summary: searchableText.slice(0, 1200) || doc.excerpt,
      lawReference: doc.tags.category || 'Uploaded document',
      authority: doc.tags.court || 'Uploaded knowledge base',
      keywords: [...(doc.tags.acts || []), ...(doc.tags.sections || [])],
      tags: [doc.tags.category, ...(doc.tags.acts || []), ...(doc.tags.sections || [])].filter(Boolean),
      sourceType: 'uploaded',
      score,
      court: doc.tags.court || 'Uploaded file',
      year: new Date(doc.addedAt).getFullYear(),
    }
  })

  const datasetMatches = legalDataset.map((entry) => ({
    id: entry.id,
    title: entry.title,
    summary: entry.simplified_explanation,
    lawReference: entry.law_reference,
    authority: entry.authority,
    keywords: entry.keywords,
    tags: [entry.category, entry.law_reference],
    sourceType: 'dataset',
    score: overlapScore(query, `${entry.title} ${entry.description} ${entry.law_reference}`, entry.keywords),
    court: entry.authority,
    year: 2024,
  }))

  return [...storedDocs, ...datasetMatches]
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry, index) => ({
      ...entry,
      match: clamp(Math.round(58 + entry.score * 6 - index * 3), 52, 96),
    }))
}

function courtDuration(court) {
  const map = {
    'Supreme Court': '18 months',
    'Supreme Court of India': '18 months',
    'Delhi High Court': '14 months',
    'Bombay High Court': '16 months',
    'NCLT': '10 months',
    'National Company Law Tribunal': '10 months',
  }
  return map[court] || '15 months'
}

function dashboardFallback(formData, matches) {
  const description = formData.description.toLowerCase()
  let score = 48

  ;['agreement', 'invoice', 'email', 'notice', 'admitted', 'document', 'payment', 'clause', 'registered'].forEach((token) => {
    if (description.includes(token)) score += 4
  })
  ;['delay', 'oral', 'unclear', 'dispute', 'limitation', 'contradiction', 'missing'].forEach((token) => {
    if (description.includes(token)) score -= 4
  })

  score += Math.min(formData.sections.length * 3, 9)
  score = clamp(score, 28, 82)

  const settlement = clamp(10 + formData.sections.length, 8, 16)
  let dismissal = clamp(100 - score - settlement, 10, 55)
  let allowance = 100 - dismissal - settlement
  if (allowance < 20) {
    allowance = 20
    dismissal = 100 - allowance - settlement
  }

  const cases = (matches.length ? matches : getKnowledgeMatches(formData.description, 3)).slice(0, 3).map((match, index) => ({
    id: match.id,
    name: match.title,
    year: match.year || 2024 - index,
    court: match.court || formData.court,
    match: match.match,
    outcome: match.match >= 80 ? 'Allowance' : match.match >= 68 ? 'Settlement' : 'Dismissal',
    factSimilarity: match.match >= 82 ? 'High' : match.match >= 70 ? 'Medium' : 'Low',
    legalSimilarity: match.score >= 5 ? 'High' : match.score >= 3 ? 'Medium' : 'Low',
    tags: unique([...(match.tags || []).slice(0, 3), match.sourceType === 'uploaded' ? 'Uploaded file' : 'Knowledge base']),
    reason: match.summary,
  }))

  const positives = [
    { feature: 'Documentary support', value: 0.24, direction: description.includes('agreement') || description.includes('invoice') ? 'positive' : 'negative' },
    { feature: 'Jurisdiction fit', value: 0.18, direction: formData.court ? 'positive' : 'negative' },
    { feature: 'Section alignment', value: 0.16, direction: formData.sections.length ? 'positive' : 'negative' },
    { feature: 'Factual clarity', value: 0.12, direction: formData.description.length > 240 ? 'positive' : 'negative' },
  ]

  return {
    analytics: {
      winRate: allowance,
      avgDuration: courtDuration(formData.court),
      judgeTendency: score >= 60 ? 'Moderately receptive' : 'Cautious / strict',
      outcomes: [
        { name: 'Allowance', value: allowance, color: OUTCOME_COLORS.Allowance },
        { name: 'Dismissal', value: dismissal, color: OUTCOME_COLORS.Dismissal },
        { name: 'Settlement', value: settlement, color: OUTCOME_COLORS.Settlement },
      ],
    },
    summary: matches.length
      ? `Matched against ${matches.length} local legal knowledge sources and uploaded references.`
      : 'Generated from client-side legal heuristics using the active matter description.',
    cases,
    explanation: {
      top_features: positives,
      confidence_band: {
        low: clamp((allowance - 10) / 100, 0.1, 0.9),
        high: clamp((allowance + 10) / 100, 0.15, 0.95),
      },
    },
  }
}

function stripJsonFence(text = '') {
  return text.replace(/```json/gi, '').replace(/```/g, '').trim()
}

async function callClientAi(systemPrompt, userPrompt, maxTokens = 1400) {
  const active = resolveActiveAiConfig()
  const apiKey = active?.apiKey || import.meta.env.VITE_OPENROUTER_API_KEY
  const provider = active?.provider || 'openrouter'
  const model = active?.model || import.meta.env.VITE_OPENROUTER_MODEL || 'openai/gpt-4o-mini'
  const baseUrl = active?.baseUrl || 'https://openrouter.ai/api/v1/chat/completions'
  const { maxTokens: initialMaxTokens } = computeDynamicMaxTokens({
    provider,
    model,
    systemPrompt,
    userPrompt,
    requestedMaxTokens: maxTokens,
  })

  if (!apiKey) {
    throw new Error('No AI key configured. Add one in API Settings to enable AI-powered tools.')
  }

  if (provider === 'anthropic') {
    let currentMaxTokens = initialMaxTokens
    let response = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: currentMaxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    })

    let errorText = response.ok ? '' : await response.text()
    if (!response.ok && shouldRetryWithLowerMaxTokens(response.status, errorText)) {
      currentMaxTokens = reduceMaxTokens(currentMaxTokens)
      response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: currentMaxTokens,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      })
      errorText = response.ok ? '' : await response.text()
    }

    if (!response.ok) {
      throw new Error(`AI API error (${response.status}): ${errorText.slice(0, 160)}`)
    }

    const data = await response.json()
    return data?.content?.[0]?.text || ''
  }

  const isOpenRouterStyle = provider === 'openrouter' || provider === 'custom'
  const sendRequest = async (safeMaxTokens) => fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(isOpenRouterStyle && {
        'HTTP-Referer': window.location.origin,
        'X-Title': 'Lumina Legal AI',
      }),
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: safeMaxTokens,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  })

  let currentMaxTokens = initialMaxTokens
  let response = await sendRequest(currentMaxTokens)
  let errorText = response.ok ? '' : await response.text()

  if (!response.ok && shouldRetryWithLowerMaxTokens(response.status, errorText)) {
    currentMaxTokens = reduceMaxTokens(currentMaxTokens)
    response = await sendRequest(currentMaxTokens)
    errorText = response.ok ? '' : await response.text()
  }

  if (!response.ok) {
    throw new Error(`AI API error (${response.status}): ${errorText.slice(0, 160)}`)
  }

  const data = await response.json()
  return data?.choices?.[0]?.message?.content || ''
}

async function callClientAiJson(systemPrompt, userPrompt) {
  const raw = await callClientAi(systemPrompt, userPrompt)
  const cleaned = stripJsonFence(raw)
  const objectMatch = cleaned.match(/\{[\s\S]*\}/)
  if (!objectMatch) {
    throw new Error('AI response did not contain valid JSON')
  }
  return JSON.parse(objectMatch[0])
}

function sanitizeDashboardResult(result, fallback) {
  const outcomes = (result?.analytics?.outcomes || fallback.analytics.outcomes).slice(0, 3).map((item) => ({
    name: item.name,
    value: clamp(Number(item.value) || 0, 0, 100),
    color: OUTCOME_COLORS[item.name] || item.color || '#94A3B8',
  }))

  return {
    analytics: {
      winRate: clamp(Number(result?.analytics?.winRate) || fallback.analytics.winRate, 1, 99),
      avgDuration: result?.analytics?.avgDuration || fallback.analytics.avgDuration,
      judgeTendency: result?.analytics?.judgeTendency || fallback.analytics.judgeTendency,
      outcomes,
    },
    summary: result?.summary || fallback.summary,
    cases: (result?.cases || fallback.cases).slice(0, 3).map((item, index) => ({
      id: item.id || `case_${index}`,
      name: item.name || fallback.cases[index]?.name || 'Comparable authority',
      year: Number(item.year) || fallback.cases[index]?.year || 2024,
      court: item.court || fallback.cases[index]?.court || 'Knowledge base',
      match: clamp(Number(item.match) || fallback.cases[index]?.match || 70, 40, 99),
      outcome: ['Allowance', 'Dismissal', 'Settlement'].includes(item.outcome) ? item.outcome : fallback.cases[index]?.outcome || 'Settlement',
      factSimilarity: item.factSimilarity || fallback.cases[index]?.factSimilarity || 'Medium',
      legalSimilarity: item.legalSimilarity || fallback.cases[index]?.legalSimilarity || 'Medium',
      tags: Array.isArray(item.tags) ? item.tags.slice(0, 4) : fallback.cases[index]?.tags || [],
      reason: item.reason || fallback.cases[index]?.reason || 'Generated from local legal context.',
      url: item.url || (item.id?.startsWith('ik_') ? `https://indiankanoon.org/doc/${item.tid}/` : ''),
    })),
    explanation: result?.explanation || fallback.explanation,
  }
}

export async function buildPredictionDashboard(formData) {
  const query = `${formData.description} ${formData.court} ${(formData.sections || []).join(' ')} ${formData.judge || ''}`
  const kanoonMatches = await fetchIndianKanoonMatches(query)
  const localMatches = getKnowledgeMatches(query, 6)
  const matches = [...kanoonMatches, ...localMatches].sort((a, b) => (b.match || 0) - (a.match || 0)).slice(0, 6)
  const fallback = dashboardFallback(formData, matches)

  try {
    const context = matches.map((match, index) => `${index + 1}. ${match.title} | ${match.lawReference} | URL: ${match.tid ? `https://indiankanoon.org/doc/${match.tid}/` : 'None'} | ${match.summary}`).join('\n')
    const aiResult = await callClientAiJson(
      'You are a strict Indian legal strategy analyst. Return JSON only. CRITICAL: Do NOT invent case names. Do NOT use placeholder names like "State vs. XYZ", "ABC vs. State", or common generic names like "Rahul Meena" unless they are EXPLICITLY provided in the REAL Case Matches context. If a case is not in the context, do not include it. Priority: 1. Indian Kanoon matches, 2. Uploaded documents, 3. Statutory references. If you have no real cases, return an empty "cases" list.',
      `Matter summary:\n${formData.description}\n\nCourt: ${formData.court}\nJudge: ${formData.judge || 'Not specified'}\nSections: ${(formData.sections || []).join(', ') || 'None'}\n\nREAL Case Matches from Indian Kanoon (ONLY USE THESE):\n${context}\n\nReturn JSON with keys analytics, summary, cases, explanation.\ncases = array of objects with {id,name,year,court,match,outcome,factSimilarity,legalSimilarity,tags,reason,url}`
    )
    return sanitizeDashboardResult(aiResult, fallback)
  } catch {
    return fallback
  }
}

function argumentFallback(formData, matches) {
  const authorities = matches.length
    ? matches.map((match, index) => `${index + 1}. ${match.title} — ${match.lawReference}`).join('\n')
    : '1. No closely matching authority was found in the local knowledge base. Build the record around documents, chronology, and statutory framing.'

  const sideLabel = formData.side === 'petitioner' ? 'petitioner / claimant' : 'respondent / defendant'

  return {
    framing: `Represent the ${sideLabel} by anchoring the dispute around the clearest provable facts, the cleanest statutory hook, and the narrowest relief that the record can support. Start with a disciplined chronology and only then move to legal conclusions.`,
    arguments: `1. Lead with the most provable factual proposition in the record.\n2. Tie that proposition to the most relevant legal authority from the knowledge base.\n3. Show why the opposite side's narrative is internally inconsistent, delayed, unsupported, or legally overbroad.\n4. End with a practical relief request tailored to the present forum.`,
    counter_strategy: `Expect the other side to challenge maintainability, factual completeness, limitation, and credibility. Prepare a clean rebuttal chart on documents, dates, notices, and statutory compliance.`,
    authorities,
    next_steps: `Collect the underlying contracts, correspondence, proof of service, payment trail, and any regulatory notices. Turn the case IDs into a separate annexure if you plan to rely on them directly.`,
  }
}

export async function buildArgumentDraft(formData) {
  const kanoonMatches = await fetchIndianKanoonMatches(`${formData.issue} ${formData.case_ids}`)
  const localMatches = getKnowledgeMatches(`${formData.issue} ${formData.case_ids}`, 5)
  const matches = [...kanoonMatches, ...localMatches].sort((a, b) => (b.match || 0) - (a.match || 0)).slice(0, 5)
  const fallback = argumentFallback(formData, matches)

  try {
    const context = matches.map((match, index) => `${index + 1}. ${match.title} | ${match.lawReference} | ${match.summary}`).join('\n')
    return await callClientAiJson(
      'You are an Indian litigation drafting assistant. Return strict JSON only. Be concise, practical, and advocacy-oriented. Avoid pretending that uploaded notes are binding precedent; treat them as context.',
      `Issue summary:\n${formData.issue}\n\nSide: ${formData.side}\nRelevant case IDs: ${formData.case_ids || 'None'}\n\nKnowledge context:\n${context}\n\nReturn JSON with keys framing, arguments, counter_strategy, authorities, next_steps. Use plain text in each field.`
    )
  } catch {
    return fallback
  }
}

function sentenceTitle(sentence) {
  const cleaned = sentence
    .replace(/\b(on|dated|date|at|by|the)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  const words = cleaned.split(' ').slice(0, 8).join(' ')
  return words ? `${words}${cleaned.split(' ').length > 8 ? '…' : ''}` : 'Case event'
}

function parseHumanDate(value) {
  const raw = value.trim().replace(/,/g, '')
  const direct = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (direct) {
    let [, day, month, year] = direct
    if (year.length === 2) year = `20${year}`
    const parsed = new Date(Number(year), Number(month) - 1, Number(day))
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  const long = raw.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})$/i) || raw.match(/^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\s+(\d{4})$/i)
  if (long) {
    let day
    let monthName
    let year
    if (/^[A-Za-z]/.test(long[1])) {
      ;[, monthName, day, year] = long
    } else {
      ;[, day, monthName, year] = long
    }
    const month = MONTHS[monthName.toLowerCase()]
    if (month === undefined) return null
    const parsed = new Date(Number(year), month, Number(day))
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  return null
}

export function extractTimelineFromText(text) {
  const sentenceParts = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20)

  const dateRegex = /(\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}\b|\b[A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?\s+\d{4}\b)/gi

  const events = sentenceParts.flatMap((sentence) => {
    const matches = sentence.match(dateRegex) || []
    return matches.map((rawDate) => {
      const parsed = parseHumanDate(rawDate)
      return {
        rawDate,
        sortDate: parsed ? formatDate(parsed) : '9999-12-31',
        date: parsed ? formatDate(parsed) : 'Unknown',
        title: sentenceTitle(sentence.replace(rawDate, '').trim()),
        description: sentence,
      }
    })
  })

  const deduped = unique(events.map((event) => `${event.date}|${event.title}|${event.description}`)).map((key) => {
    const [date, title, description] = key.split('|')
    return { date, title, description, rawDate: date, sortDate: date === 'Unknown' ? '9999-12-31' : date }
  })

  const sorted = deduped
    .sort((a, b) => a.sortDate.localeCompare(b.sortDate))
    .map(({ sortDate, ...rest }) => rest)

  return {
    events: sorted,
    message: sorted.length
      ? `Extracted ${sorted.length} dated event${sorted.length === 1 ? '' : 's'} from the material you provided.`
      : 'No clear dated events were found. Add more complete sentences with explicit dates.',
  }
}


