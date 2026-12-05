import JSZip from 'jszip';
import { classifyInvoice, normalizeAmount, normalizeDate, parseInvoiceText } from './parser.js';

function extractTag(xml, tagNames) {
  for (const tag of tagNames) {
    const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tag}>`, 'i');
    const m = xml.match(re);
    if (m && m[1] && m[1].trim()) {
      return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
    }
  }
  return '';
}

function renderStructuredInvoicePreview(inv) {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const accent = inv.invoiceType.includes('铁路') ? '#1E40AF' : '#9E3D2E';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 104, 904, 404);

  ctx.fillStyle = accent;
  ctx.font = '600 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(inv.invoiceType || '电子发票（OFD/XML）', 480, 54);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = '15px "SF Mono", Menlo, monospace';
  ctx.fillText(`发票号码：${inv.invoiceNo || '-'}`, 930, 48);
  ctx.fillText(`开票日期：${inv.date || '-'}`, 930, 76);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(28, 212); ctx.lineTo(932, 212);
  ctx.moveTo(480, 104); ctx.lineTo(480, 212);
  ctx.moveTo(28, 252); ctx.lineTo(932, 252);
  ctx.moveTo(28, 396); ctx.lineTo(932, 396);
  ctx.moveTo(28, 450); ctx.lineTo(932, 450);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '600 14px "PingFang SC", sans-serif';
  ctx.fillText('购买方信息', 44, 130);
  ctx.fillText('销售方信息', 496, 130);

  ctx.fillStyle = '#0F172A';
  ctx.font = '15px "PingFang SC", sans-serif';
  ctx.fillText(`名  称：${(inv.buyer || '-').slice(0, 22)}`, 44, 162);
  ctx.fillText(`名  称：${(inv.seller || '-').slice(0, 22)}`, 496, 162);

  ctx.fillStyle = '#334155';
  ctx.font = '13px "SF Mono", Menlo, monospace';
  ctx.fillText(`购买方税号：${inv.buyerTaxId || '-'}`, 44, 194);
  ctx.fillText(`销售方税号：${inv.sellerTaxId || '-'}`, 496, 194);

  ctx.fillStyle = accent;
  ctx.font = '600 14px "PingFang SC", sans-serif';
  ctx.fillText('项目名称', 48, 237);
  ctx.textAlign = 'right';
  ctx.fillText('不含税金额', 690, 237);
  ctx.fillText('税额', 805, 237);
  ctx.fillText('价税合计', 916, 237);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '16px "PingFang SC", sans-serif';
  ctx.fillText((inv.itemName || '-').slice(0, 32), 48, 294);

  ctx.textAlign = 'right';
  ctx.font = '16px "SF Mono", Menlo, monospace';
  ctx.fillText(`¥${(inv.amountExTax || 0).toFixed(2)}`, 690, 294);
  ctx.fillText(`¥${(inv.taxAmount || 0).toFixed(2)}`, 805, 294);
  ctx.font = '700 16px "SF Mono", Menlo, monospace';
  ctx.fillText(`¥${(inv.totalAmount || 0).toFixed(2)}`, 916, 294);

  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '600 16px "PingFang SC", sans-serif';
  ctx.fillText('价税合计（小写）', 48, 430);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 22px "SF Mono", Menlo, monospace';
  ctx.fillText(`¥ ${(inv.totalAmount || 0).toFixed(2)}`, 916, 431);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '13px "PingFang SC", sans-serif';
  ctx.fillText(`源文件：${inv.fileName} · 票汇 Pro 纯本地结构化解析视图`, 48, 484);

  return canvas.toDataURL('image/png');
}

/**
 * Pure deterministic Chinese State Taxation Administration e-invoice XML parser (数电票 XML / OFD 内部发票 XML)
 */
export function parseTaxXmlText(xmlString, fileName = 'invoice.xml') {
  const invoiceNo = extractTag(xmlString, [
    'InvoiceNo', 'Fphm', 'InvoiceNumber', 'EIid', 'Number',
  ]);
  const invoiceCode = extractTag(xmlString, ['InvoiceCode', 'Fpdm']);
  const rawDate = extractTag(xmlString, ['IssueTime', 'Kprq', 'IssueDate', 'InvoiceDate']);
  const date = normalizeDate(rawDate);

  const buyer = extractTag(xmlString, ['BuyerName', 'Gmfmc', 'PurchaserName']);
  const buyerTaxId = extractTag(xmlString, ['BuyerIdNum', 'BuyerTaxID', 'PurchaserTaxId', 'GmfNsrsbh']);
  const seller = extractTag(xmlString, ['SellerName', 'Xsfmc', 'SaleName']);
  const sellerTaxId = extractTag(xmlString, ['SellerIdNum', 'SellerTaxID', 'XsfNsrsbh']);
  const itemName = extractTag(xmlString, ['ItemName', 'Spmc', 'TaxClassifiedName', 'GoodsName']) || fileName.replace(/\.(xml|ofd)$/i, '');

  const amountExTax = normalizeAmount(extractTag(xmlString, ['TotalAmWithoutTax', 'Hjje', 'TaxExclusiveTotalAmount', 'AmountWithoutTax']));
  const taxAmount = normalizeAmount(extractTag(xmlString, ['TotalTaxAm', 'Hjse', 'TaxTotalAmount', 'TaxAmount']));
  let totalAmount = normalizeAmount(extractTag(xmlString, ['TotalTax-includedAmount', 'TotalTaxIncludedAmount', 'Jshj', 'TaxInclusiveTotalAmount', 'TotalAmount']));

  if (!totalAmount && amountExTax > 0) {
    totalAmount = Math.round((amountExTax + taxAmount) * 100) / 100;
  }

  let invoiceType = '数电电子发票 (XML/OFD)';
  if (/专用发票/.test(xmlString)) invoiceType = '数电专用发票';
  else if (/普通发票/.test(xmlString)) invoiceType = '数电普通发票';
  else if (/铁路电子客票/.test(xmlString)) invoiceType = '铁路电子客票';

  const category = classifyInvoice(xmlString, seller, itemName);
  const confidence = invoiceNo && date && totalAmount > 0 ? 'verified' : 'review';

  return {
    fileName,
    invoiceType,
    invoiceCode,
    invoiceNo,
    date,
    buyer,
    buyerTaxId,
    seller: seller || '待核对销售方',
    sellerTaxId,
    itemName,
    amountExTax,
    taxAmount,
    totalAmount,
    category,
    confidence,
  };
}

/**
 * Parse a Chinese .ofd e-invoice (ZIP container with XML metadata + Page Content.xml TextCode nodes).
 */
export async function parseOfdArrayBuffer(arrayBuffer, fileName = 'invoice.ofd') {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const paths = Object.keys(zip.files);

  // 1. Check for official structured invoice XML inside OFD archive
  const structuredCandidates = paths.filter((p) =>
    /original_invoice\.xml|invoice\.xml|e_invoice\.xml|einvoice\.xml|customtags?\.xml/i.test(p)
  );
  for (const p of structuredCandidates) {
    const xml = await zip.files[p].async('string');
    const parsed = parseTaxXmlText(xml, fileName);
    if (parsed.invoiceNo || parsed.totalAmount > 0) {
      return {
        id: `ofd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        ...parsed,
        isDemo: false,
        pdfBytes: null,
        previewDataUrl: renderStructuredInvoicePreview(parsed),
        aspectRatio: 960 / 560,
      };
    }
  }

  // 2. Fallback: extract all <ofd:TextCode> text fragments from OFD Page Content.xml files
  const pageXmlPaths = paths.filter((p) => /Pages\/.*Content\.xml$|Content\.xml$/i.test(p));
  let extractedText = '';
  for (const p of pageXmlPaths) {
    const xml = await zip.files[p].async('string');
    const matches = [...xml.matchAll(/<(?:ofd:)?TextCode[^>]*>([\s\S]*?)<\/(?:ofd:)?TextCode>/gi)];
    extractedText += matches.map((m) => m[1].trim()).filter(Boolean).join(' ') + '\n';
  }

  const parsed = parseInvoiceText(extractedText, [], fileName);
  const taxMatches = [...extractedText.matchAll(/(?:统一社会信用代码|纳税人识别号|购买方税号|销售方税号)\s*[:：]?\s*([0-9A-Z]{15,20})/gi)]
    .map((m) => m[1].toUpperCase());
  const enriched = {
    ...parsed,
    buyerTaxId: parsed.buyerTaxId || taxMatches[0] || '',
    sellerTaxId: parsed.sellerTaxId || taxMatches[1] || '',
    invoiceType: parsed.invoiceType === '电子发票' ? '数电发票 (OFD)' : parsed.invoiceType,
  };
  return {
    id: `ofd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ...enriched,
    isDemo: false,
    pdfBytes: null,
    previewDataUrl: renderStructuredInvoicePreview(enriched),
    aspectRatio: 960 / 560,
  };
}

export async function parseXmlFile(file) {
  const xmlText = await file.text();
  const parsed = parseTaxXmlText(xmlText, file.name);
  return {
    id: `xml_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ...parsed,
    isDemo: false,
    pdfBytes: null,
    previewDataUrl: renderStructuredInvoicePreview(parsed),
    aspectRatio: 960 / 560,
  };
}

export async function parseOfdFile(file) {
  const buf = await file.arrayBuffer();
  return parseOfdArrayBuffer(buf, file.name);
}
