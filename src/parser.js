// Pure client-side Chinese E-Invoice PDF parser (数电票 / 增值税电子普票&专票 / 铁路电子客票 / 滴滴发票)
// Uses coordinate-grouped line extraction for high accuracy across multi-column Chinese invoice layouts.

export const CATEGORIES = [
  { id: '交通出行', color: '#2563EB', keywords: ['运输', '客运', '出行', '滴滴', '打车', '网约车', '铁路', '火车', '高铁', '机票', '航空', '通行费', 'ETC', '加油', '停车', '地铁', '公交'] },
  { id: '酒店住宿', color: '#7C3AED', keywords: ['住宿', '酒店', '宾馆', '旅馆', '民宿', '亚朵', '华住', '汉庭', '全季', '如家', '希尔顿', '万豪', '客房'] },
  { id: '餐饮招待', color: '#EA580C', keywords: ['餐饮', '饮食', '食品', '咖啡', '星巴克', '瑞幸', '餐费', '酒楼', '饭店', '外卖', '茶饮', '美团', '麦当劳', '肯德基'] },
  { id: '办公采购', color: '#059669', keywords: ['办公', '文具', '耗材', '打印', '纸品', '京东', '电脑', '配件', '日用品', '设备', '书', '快递', '邮寄', '物流', '顺丰'] },
  { id: '技术服务', color: '#0891B2', keywords: ['技术', '软件', '云', '服务器', '信息', '通信', '电信', '移动', '联通', '宽带', '网络', '咨询', '设计', 'AI', '广告', '推广'] },
  { id: '其他费用', color: '#64748B', keywords: [] },
];

export function classifyInvoice(text, seller = '', itemName = '') {
  const haystack = `${itemName} ${seller} ${text}`.toLowerCase();
  for (const cat of CATEGORIES) {
    if (cat.keywords.length === 0) continue;
    for (const kw of cat.keywords) {
      if (haystack.includes(kw.toLowerCase())) {
        return cat.id;
      }
    }
  }
  return '其他费用';
}

export function normalizeAmount(val) {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/[¥￥,\s]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function normalizeDate(raw) {
  if (!raw) return '';
  const m = raw.match(/(20\d{2})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/);
  if (!m) return '';
  const [, y, mo, d] = m;
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

/**
 * Group PDF.js textContent items into sorted visual lines using (y, x) coordinates.
 */
export function groupTextItemsIntoLines(items) {
  const rows = [];
  const yTolerance = 4.5;

  for (const item of items) {
    const str = (item.str || '').trim();
    if (!str) continue;
    const x = item.transform ? item.transform[4] : 0;
    const y = item.transform ? item.transform[5] : 0;

    let row = rows.find((r) => Math.abs(r.y - y) <= yTolerance);
    if (!row) {
      row = { y, cells: [] };
      rows.push(row);
    }
    row.cells.push({ x, y, str });
  }

  // PDF y grows upward, so sort descending for top-to-bottom reading order
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    r.cells.sort((a, b) => a.x - b.x);
    return {
      y: r.y,
      cells: r.cells,
      text: r.cells.map((c) => c.str).join(' '),
    };
  });
}

/**
 * Pure deterministic parser from structured lines + full text (testable in Node without DOM!).
 */
export function parseInvoiceText(fullText, lines = [], fileName = '') {
  const compact = fullText.replace(/\r/g, '\n');
  const flatNoSpaces = compact.replace(/[ \t]+/g, ' ');

  // 1. Invoice Type
  let invoiceType = '电子发票';
  if (/电子发票\s*[（(]普通发票[)）]/.test(flatNoSpaces)) invoiceType = '数电普通发票';
  else if (/电子发票\s*[（(]增值税专用发票[)）]/.test(flatNoSpaces)) invoiceType = '数电专用发票';
  else if (/增值税电子专用发票/.test(flatNoSpaces)) invoiceType = '增值税电子专票';
  else if (/增值税电子普通发票/.test(flatNoSpaces)) invoiceType = '增值税电子普票';
  else if (/电子发票\s*[（(]铁路电子客票[)）]|铁路电子客票/.test(flatNoSpaces)) invoiceType = '铁路电子客票';
  else if (/航空运输电子客票行程单/.test(flatNoSpaces)) invoiceType = '航空电子客票';

  // 2. Invoice Number (20-digit 数电票 first, then 8-digit 传统电子发票)
  let invoiceNo = '';
  const no20 = flatNoSpaces.match(/发票号码\s*[:：]?\s*(\d{20})/);
  if (no20) {
    invoiceNo = no20[1];
  } else {
    const noAny20 = flatNoSpaces.match(/\b(2[0-9]{19})\b/);
    const no8 = flatNoSpaces.match(/发票号码\s*[:：]?\s*(\d{8})\b/);
    if (no8) invoiceNo = no8[1];
    else if (noAny20) invoiceNo = noAny20[1];
  }

  // 3. Invoice Code (traditional 10-12 digit)
  let invoiceCode = '';
  const codeMatch = flatNoSpaces.match(/发票代码\s*[:：]?\s*(\d{10,12})\b/);
  if (codeMatch) invoiceCode = codeMatch[1];

  // 4. Issue Date
  let date = '';
  const dateLabeled = flatNoSpaces.match(/开票日期\s*[:：]?\s*(20\d{2}\s*[年\-/.]\s*\d{1,2}\s*[月\-/.]\s*\d{1,2}\s*日?)/);
  if (dateLabeled) {
    date = normalizeDate(dateLabeled[1]);
  } else {
    const anyDate = flatNoSpaces.match(/(20\d{2}年\d{1,2}月\d{1,2}日)/);
    if (anyDate) date = normalizeDate(anyDate[1]);
  }

  // 5. Amounts (Total incl. tax, Amount excl. tax, Tax amount)
  let totalAmount = 0;
  let amountExTax = 0;
  let taxAmount = 0;

  // Priority A: (小写) ¥123.45
  const smallMatch = flatNoSpaces.match(/[（(]?\s*小写\s*[)）]?\s*[:：]?\s*[¥￥]?\s*([0-9,]+\.\d{2})/);
  if (smallMatch) {
    totalAmount = normalizeAmount(smallMatch[1]);
  }

  // Priority B: 价税合计 ... ¥123.45
  if (!totalAmount) {
    const jshj = flatNoSpaces.match(/价税合计[\s\S]{0,40}?[¥￥]\s*([0-9,]+\.\d{2})/);
    if (jshj) totalAmount = normalizeAmount(jshj[1]);
  }

  // Priority C: 票价 (Railway e-ticket)
  if (!totalAmount) {
    const ticketPrice = flatNoSpaces.match(/票价\s*[:：]?\s*[¥￥]?\s*([0-9,]+\.\d{2})/);
    if (ticketPrice) totalAmount = normalizeAmount(ticketPrice[1]);
  }

  // Untaxed + Tax from 合 计 row: '合 计 ¥100.00 ¥6.00' or '合计 ¥100.00 ***'
  const hejiMatch = flatNoSpaces.match(/合\s*计[^\n]*?[¥￥]\s*([0-9,]+\.\d{2})(?:\s+[¥￥]\s*([0-9,]+\.\d{2}))?/);
  if (hejiMatch) {
    amountExTax = normalizeAmount(hejiMatch[1]);
    if (hejiMatch[2]) taxAmount = normalizeAmount(hejiMatch[2]);
  }

  // Fallback for totalAmount from amountExTax + taxAmount
  if (!totalAmount && amountExTax > 0) {
    totalAmount = Math.round((amountExTax + taxAmount) * 100) / 100;
  }

  // Fallback: largest ¥xx.xx number in text
  if (!totalAmount) {
    const allMoney = [...flatNoSpaces.matchAll(/[¥￥]\s*([0-9,]+\.\d{2})/g)]
      .map((m) => normalizeAmount(m[1]))
      .filter((v) => v > 0 && v < 1e8);
    if (allMoney.length > 0) {
      totalAmount = Math.max(...allMoney);
    }
  }

  // Reconcile amountExTax & taxAmount if totalAmount is known
  if (totalAmount > 0 && amountExTax === 0) {
    amountExTax = Math.round((totalAmount - taxAmount) * 100) / 100;
  } else if (totalAmount > 0 && amountExTax > 0 && taxAmount === 0 && totalAmount >= amountExTax) {
    taxAmount = Math.round((totalAmount - amountExTax) * 100) / 100;
  }

  // 6. Buyer & Seller names
  let buyer = '';
  let seller = '';

  // Try extracting all '名 称 : XXXX' occurrences (in standard Chinese invoices, 1st = Buyer, 2nd = Seller)
  const nameMatches = [...flatNoSpaces.matchAll(/名\s*称\s*[:：]\s*([^\s统一社会信用代码纳税人识别号]{2,40})/g)]
    .map((m) => m[1].trim())
    .filter((s) => s && !/^[:：]/.test(s) && s !== '纳税人识别号');

  if (nameMatches.length >= 2) {
    buyer = nameMatches[0];
    seller = nameMatches[1];
  } else if (nameMatches.length === 1) {
    seller = nameMatches[0];
  }

  // Coordinate/explicit label fallback for Seller
  const explicitSeller = flatNoSpaces.match(/销\s*售\s*方[\s\S]{0,20}?名\s*称\s*[:：]\s*([^\s]{2,40})/);
  if (explicitSeller) seller = explicitSeller[1].trim();
  const explicitBuyer = flatNoSpaces.match(/购\s*买\s*方[\s\S]{0,20}?名\s*称\s*[:：]\s*([^\s]{2,40})/);
  if (explicitBuyer) buyer = explicitBuyer[1].trim();

  // Railway ticket fallback
  if (!seller && invoiceType === '铁路电子客票') {
    seller = '中国国家铁路集团有限公司';
  }

  // 7. Item / Service name (often starts with *税务简称*具体名称)
  let itemName = '';
  const starItem = flatNoSpaces.match(/\*[^*\n]{1,16}\*[^\s\n]{1,36}/);
  if (starItem) {
    itemName = starItem[0].trim();
  } else if (invoiceType === '铁路电子客票') {
    const route = flatNoSpaces.match(/([\u4e00-\u9fa5]{2,6}站)\s*[-—→至]\s*([\u4e00-\u9fa5]{2,6}站)/);
    itemName = route ? `铁路客票 (${route[1]}→${route[2]})` : '铁路电子客票';
  } else {
    itemName = fileName.replace(/\.pdf$/i, '').slice(0, 32) || '通用报销项目';
  }

  const category = classifyInvoice(flatNoSpaces, seller, itemName);
  const confidence = invoiceNo && date && totalAmount > 0 ? 'verified' : 'review';

  return {
    fileName,
    invoiceType,
    invoiceCode,
    invoiceNo,
    date,
    buyer,
    seller: seller || '待核对销售方',
    itemName,
    amountExTax,
    taxAmount,
    totalAmount,
    category,
    confidence,
  };
}

/**
 * Detect duplicates in an invoice array (mutates/returns new array with status & duplicateOf).
 */
export function annotateDuplicates(invoices) {
  const seenByNo = new Map();
  const seenBySignature = new Map();

  return invoices.map((inv, idx) => {
    const normNo = (inv.invoiceNo || '').trim();
    let isDup = false;
    let duplicateOf = null;

    if (normNo.length >= 6) {
      if (seenByNo.has(normNo)) {
        isDup = true;
        duplicateOf = seenByNo.get(normNo);
      } else {
        seenByNo.set(normNo, idx + 1);
      }
    } else if (inv.date && inv.totalAmount > 0 && inv.seller && inv.seller !== '待核对销售方') {
      const sig = `${inv.date}|${inv.seller}|${inv.totalAmount.toFixed(2)}`;
      if (seenBySignature.has(sig)) {
        isDup = true;
        duplicateOf = seenBySignature.get(sig);
      } else {
        seenBySignature.set(sig, idx + 1);
      }
    }

    return {
      ...inv,
      isDuplicate: isDup,
      duplicateOf,
      status: isDup ? 'duplicate' : inv.confidence === 'verified' ? 'valid' : 'review',
    };
  });
}

/**
 * Browser-only PDF parser using bundled pdfjs-dist + local CJK CMaps.
 */
export async function parsePdfFile(file, pdfjsLib) {
  const arrayBuffer = await file.arrayBuffer();
  const bytesCopy = new Uint8Array(arrayBuffer.slice(0));

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: './cmaps/',
    cMapPacked: true,
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;
  let fullText = '';
  let allLines = [];

  for (let p = 1; p <= Math.min(pdfDoc.numPages, 2); p++) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent();
    const lines = groupTextItemsIntoLines(textContent.items);
    allLines = allLines.concat(lines);
    fullText += lines.map((l) => l.text).join('\n') + '\n';
  }

  // Render crisp preview thumbnail of page 1
  let previewDataUrl = '';
  let aspectRatio = 1.6;
  try {
    const page1 = await pdfDoc.getPage(1);
    const viewport = page1.getViewport({ scale: 1.5 });
    aspectRatio = viewport.width / viewport.height;
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page1.render({ canvasContext: ctx, viewport }).promise;
    previewDataUrl = canvas.toDataURL('image/png');
  } catch {
    previewDataUrl = '';
  }

  const parsed = parseInvoiceText(fullText, allLines, file.name);
  return {
    id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ...parsed,
    isDemo: false,
    pdfBytes: bytesCopy,
    previewDataUrl,
    aspectRatio,
  };
}
