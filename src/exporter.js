import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { PDFDocument, rgb } from 'pdf-lib';

/**
 * Export multi-sheet financial reimbursement workbook (.xlsx)
 */
export function exportReimbursementExcel(invoices, options = {}) {
  const {
    applicant = '',
    department = '',
    reportTitle = '费用报销电子发票汇总表',
    excludeDuplicates = true,
    isPro = false,
  } = options;

  const validList = excludeDuplicates
    ? invoices.filter((i) => !i.isDuplicate)
    : invoices;
  const dupList = invoices.filter((i) => i.isDuplicate || i.status === 'review');

  const totalExTax = validList.reduce((s, i) => s + (Number(i.amountExTax) || 0), 0);
  const totalTax = validList.reduce((s, i) => s + (Number(i.taxAmount) || 0), 0);
  const totalAmount = validList.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0);

  const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });

  // Sheet 1: 明细台账
  const detailHeader = [
    [reportTitle],
    [
      '报销人', applicant || '（可填写）',
      '部门', department || '（可填写）',
      '导出时间', nowStr,
      '有效张数', validList.length,
      '有效报销总额(元)', Number(totalAmount.toFixed(2)),
    ],
    [],
    [
      '序号', '状态', '费用分类', '开票日期', '发票类型',
      '发票号码', '销售方名称', '项目内容', '不含税金额(元)',
      '税额(元)', '价税合计(元)', '文件名',
    ],
  ];

  const detailRows = validList.map((inv, idx) => [
    idx + 1,
    inv.isDuplicate ? '重复预警' : inv.status === 'review' ? '待核对' : '有效',
    inv.category,
    inv.date || '-',
    inv.invoiceType,
    inv.invoiceNo || '-',
    inv.seller,
    inv.itemName,
    Number((Number(inv.amountExTax) || 0).toFixed(2)),
    Number((Number(inv.taxAmount) || 0).toFixed(2)),
    Number((Number(inv.totalAmount) || 0).toFixed(2)),
    inv.fileName,
  ]);

  detailRows.push([
    '合计', '', '', '', '', '', '', `共 ${validList.length} 张有效发票`,
    Number(totalExTax.toFixed(2)),
    Number(totalTax.toFixed(2)),
    Number(totalAmount.toFixed(2)),
    isPro ? '' : '由 票汇 Pro 免费版本地生成',
  ]);

  const wsDetail = XLSX.utils.aoa_to_sheet([...detailHeader, ...detailRows]);
  wsDetail['!cols'] = [
    { wch: 7 }, { wch: 10 }, { wch: 11 }, { wch: 13 }, { wch: 16 },
    { wch: 24 }, { wch: 28 }, { wch: 28 }, { wch: 15 },
    { wch: 12 }, { wch: 15 }, { wch: 26 },
  ];

  // Sheet 2: 分类汇总
  const byCategory = new Map();
  for (const inv of validList) {
    const key = inv.category || '其他费用';
    const cur = byCategory.get(key) || { count: 0, exTax: 0, tax: 0, total: 0 };
    cur.count += 1;
    cur.exTax += Number(inv.amountExTax) || 0;
    cur.tax += Number(inv.taxAmount) || 0;
    cur.total += Number(inv.totalAmount) || 0;
    byCategory.set(key, cur);
  }

  const summaryRows = [
    ['费用分类汇总表'],
    [],
    ['费用分类', '发票张数', '不含税金额(元)', '税额(元)', '价税合计(元)', '占比'],
  ];

  for (const [cat, stat] of [...byCategory.entries()].sort((a, b) => b[1].total - a[1].total)) {
    const pct = totalAmount > 0 ? `${((stat.total / totalAmount) * 100).toFixed(1)}%` : '0.0%';
    summaryRows.push([
      cat,
      stat.count,
      Number(stat.exTax.toFixed(2)),
      Number(stat.tax.toFixed(2)),
      Number(stat.total.toFixed(2)),
      pct,
    ]);
  }
  summaryRows.push([
    '总计',
    validList.length,
    Number(totalExTax.toFixed(2)),
    Number(totalTax.toFixed(2)),
    Number(totalAmount.toFixed(2)),
    '100.0%',
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 14 }, { wch: 11 }, { wch: 16 }, { wch: 13 }, { wch: 16 }, { wch: 10 },
  ];

  // Sheet 3: 异常与重复核查
  const auditRows = [
    ['重复与待核对发票清单'],
    [],
    ['风险类型', '发票号码', '开票日期', '销售方名称', '价税合计(元)', '文件名', '说明'],
  ];
  if (dupList.length === 0) {
    auditRows.push(['全部正常', '-', '-', '-', 0, '-', '未检测到重复发票或关键字段缺失']);
  } else {
    for (const inv of dupList) {
      auditRows.push([
        inv.isDuplicate ? '重复发票' : '字段待核对',
        inv.invoiceNo || '-',
        inv.date || '-',
        inv.seller,
        Number((Number(inv.totalAmount) || 0).toFixed(2)),
        inv.fileName,
        inv.isDuplicate ? `与第 ${inv.duplicateOf} 行发票号重复，已自动拦截` : '请核对原票金额/日期/发票号',
      ]);
    }
  }
  const wsAudit = XLSX.utils.aoa_to_sheet(auditRows);
  wsAudit['!cols'] = [
    { wch: 12 }, { wch: 24 }, { wch: 13 }, { wch: 28 }, { wch: 15 }, { wch: 26 }, { wch: 32 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsDetail, '报销明细台账');
  XLSX.utils.book_append_sheet(wb, wsSummary, '按分类汇总');
  XLSX.utils.book_append_sheet(wb, wsAudit, '查重核查表');

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  XLSX.writeFile(wb, `报销发票汇总_${stamp}_${validList.length}张.xlsx`);
}

function dataUrlToUint8Array(dataUrl) {
  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function isJpegBytes(bytes) {
  return bytes && bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function isPngBytes(bytes) {
  return (
    bytes &&
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

async function embedRasterImage(outPdf, bytes, mimeHint = '') {
  const hint = String(mimeHint || '').toLowerCase();
  if (isJpegBytes(bytes) || hint.includes('jpeg') || hint.includes('jpg')) {
    return outPdf.embedJpg(bytes);
  }
  if (isPngBytes(bytes) || hint.includes('png')) {
    return outPdf.embedPng(bytes);
  }
  try {
    return await outPdf.embedPng(bytes);
  } catch {
    return outPdf.embedJpg(bytes);
  }
}

function sanitizeFilenameSegment(str, maxLen = 24, fallback = '未知销售方') {
  const cleaned = String(str || '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '')
    .replace(/\s+/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, maxLen);
  return cleaned || fallback;
}

/**
 * Build deterministic reimbursement-friendly filename:
 * YYYY-MM-DD_<safeSeller>_<amount>_<shortNo>.<ext>
 * Safely deduplicates colliding names by appending _2, _3, ...
 */
export function buildRenamedInvoiceFilename(inv, usedNames = new Set()) {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(inv.date || '') ? inv.date : '0000-00-00';
  const safeSeller = sanitizeFilenameSegment(inv.seller, 24, '未知销售方');
  const amountPart = (Number(inv.totalAmount) || 0).toFixed(2);
  const rawNo = String(inv.invoiceNo || '').replace(/[^0-9A-Za-z]/g, '');
  const shortNo = rawNo ? (rawNo.length > 8 ? rawNo.slice(-8) : rawNo) : 'NOID';

  const origName = inv.fileName || inv.rawFile?.name || '';
  const extMatch = origName.match(/\.([a-zA-Z0-9]{2,5})$/);
  let ext = extMatch ? extMatch[1].toLowerCase() : '';
  if (!ext) {
    const mime = (inv.imageMime || inv.rawFile?.type || '').toLowerCase();
    if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
    else if (mime.includes('png')) ext = 'png';
    else if (mime.includes('xml')) ext = 'xml';
    else ext = 'pdf';
  }

  const base = `${datePart}_${safeSeller}_${amountPart}_${shortNo}`;
  let candidate = `${base}.${ext}`;
  let seq = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base}_${seq}.${ext}`;
    seq += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Package uploaded real invoice files cleanly renamed into a browser-downloaded .zip archive.
 */
export async function exportRenamedZip(invoices, options = {}) {
  const { excludeDuplicates = true } = options;
  const list = excludeDuplicates ? invoices.filter((i) => !i.isDuplicate) : invoices;
  const realFiles = list.filter(
    (i) =>
      i.rawFile ||
      i.arrayBuffer ||
      (i.pdfBytes && i.pdfBytes.length > 0) ||
      (i.imageBytes && i.imageBytes.length > 0)
  );

  if (realFiles.length === 0) {
    throw new Error('当前列表暂无真实发票原件（样例数据无原文件），请先拖入真实 PDF / OFD / XML / 图片收据');
  }

  const zip = new JSZip();
  const usedNames = new Set();
  const fileNames = [];

  for (const inv of realFiles) {
    const renamed = buildRenamedInvoiceFilename(inv, usedNames);
    const payload = inv.rawFile || inv.arrayBuffer || inv.pdfBytes || inv.imageBytes;
    zip.file(renamed, payload);
    fileNames.push(renamed);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  a.href = url;
  a.download = `发票规范重命名打包_${stamp}_${fileNames.length}张.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return { count: fileNames.length, fileNames };
}

/**
 * Export print-ready A4 2-up or 4-up imposed PDF (.pdf)
 * Real PDF bytes are embedded vector-natively via pdf-lib; demo invoices embed their crisp PNG render.
 */
export async function exportA4ImposedPdf(invoices, options = {}) {
  const {
    perPage = 2, // 2 or 4
    showCutLine = true,
    excludeDuplicates = true,
  } = options;

  const list = excludeDuplicates ? invoices.filter((i) => !i.isDuplicate) : invoices;
  if (list.length === 0) throw new Error('没有可导出的有效发票');

  const outPdf = await PDFDocument.create();
  const A4_W = 595.28;
  const A4_H = 841.89;
  const MARGIN = 26;

  // Define slot bounding boxes on A4
  const getSlots = () => {
    if (perPage === 4) {
      const colW = (A4_W - MARGIN * 3) / 2;
      const rowH = (A4_H - MARGIN * 3) / 2;
      return [
        { x: MARGIN, y: A4_H - MARGIN - rowH, w: colW, h: rowH },
        { x: MARGIN * 2 + colW, y: A4_H - MARGIN - rowH, w: colW, h: rowH },
        { x: MARGIN, y: MARGIN, w: colW, h: rowH },
        { x: MARGIN * 2 + colW, y: MARGIN, w: colW, h: rowH },
      ];
    }
    const slotW = A4_W - MARGIN * 2;
    const slotH = (A4_H - MARGIN * 3) / 2;
    return [
      { x: MARGIN, y: A4_H - MARGIN - slotH, w: slotW, h: slotH },
      { x: MARGIN, y: MARGIN, w: slotW, h: slotH },
    ];
  };

  const slots = getSlots();

  for (let i = 0; i < list.length; i += perPage) {
    const page = outPdf.addPage([A4_W, A4_H]);
    const chunk = list.slice(i, i + perPage);

    for (let j = 0; j < chunk.length; j++) {
      const inv = chunk[j];
      const slot = slots[j];

      if (inv.pdfBytes && inv.pdfBytes.length > 0) {
        try {
          const srcDoc = await PDFDocument.load(inv.pdfBytes, { ignoreEncryption: true });
          const [embeddedPage] = await outPdf.embedPdf(srcDoc, [0]);
          const dims = embeddedPage.scale(1);
          const scale = Math.min(slot.w / dims.width, slot.h / dims.height);
          const drawW = dims.width * scale;
          const drawH = dims.height * scale;
          const drawX = slot.x + (slot.w - drawW) / 2;
          const drawY = slot.y + (slot.h - drawH) / 2;
          page.drawPage(embeddedPage, { x: drawX, y: drawY, width: drawW, height: drawH });
          continue;
        } catch {
          // Fall back to raster preview if PDF structure uses unsupported stream features
        }
      }

      if (inv.imageBytes && inv.imageBytes.length > 0) {
        try {
          const rasterImg = await embedRasterImage(outPdf, inv.imageBytes, inv.imageMime);
          const scale = Math.min(slot.w / rasterImg.width, slot.h / rasterImg.height);
          const drawW = rasterImg.width * scale;
          const drawH = rasterImg.height * scale;
          const drawX = slot.x + (slot.w - drawW) / 2;
          const drawY = slot.y + (slot.h - drawH) / 2;
          page.drawImage(rasterImg, { x: drawX, y: drawY, width: drawW, height: drawH });
          continue;
        } catch {
          // Fall back to previewDataUrl if direct image embed fails
        }
      }

      if (inv.previewDataUrl) {
        const mimeHeader = inv.previewDataUrl.slice(0, 48);
        const imgBytes = dataUrlToUint8Array(inv.previewDataUrl);
        const rasterImg = await embedRasterImage(outPdf, imgBytes, mimeHeader);
        const scale = Math.min(slot.w / rasterImg.width, slot.h / rasterImg.height);
        const drawW = rasterImg.width * scale;
        const drawH = rasterImg.height * scale;
        const drawX = slot.x + (slot.w - drawW) / 2;
        const drawY = slot.y + (slot.h - drawH) / 2;
        page.drawImage(rasterImg, { x: drawX, y: drawY, width: drawW, height: drawH });
      }
    }

    if (showCutLine) {
      const midY = A4_H / 2;
      page.drawLine({
        start: { x: 16, y: midY },
        end: { x: A4_W - 16, y: midY },
        thickness: 0.7,
        color: rgb(0.65, 0.68, 0.72),
        dashArray: [5, 4],
      });
      if (perPage === 4) {
        const midX = A4_W / 2;
        page.drawLine({
          start: { x: midX, y: 16 },
          end: { x: midX, y: A4_H - 16 },
          thickness: 0.7,
          color: rgb(0.65, 0.68, 0.72),
          dashArray: [5, 4],
        });
      }
    }
  }

  const pdfBytes = await outPdf.save();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  a.href = url;
  a.download = `发票A4_${perPage}拼打印版_${stamp}_${list.length}张.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
