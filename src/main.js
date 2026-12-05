import * as pdfjsLib from 'pdfjs-dist';
import {
  CATEGORIES,
  annotateDuplicates,
  classifyInvoice,
  normalizeAmount,
  normalizeDate,
  parsePdfFile,
} from './parser.js';
import { parseOfdFile, parseXmlFile } from './ofdXmlParser.js';
import { buildDemoInvoices } from './demoData.js';
import {
  exportA4ImposedPdf,
  exportReimbursementExcel,
  exportRenamedZip,
} from './exporter.js';
import {
  activateUrgentPass,
  getFreeLimit,
  getPlanMode,
  getUrgentPassUntil,
  isProUnlocked,
  saveLicenseKey,
} from './license.js';

// Point PDF.js worker to our bundled local copy (zero external CDN dependency!)
pdfjsLib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';

const state = {
  invoices: [],
  activeTab: 'ledger', // 'ledger' | 'print'
  searchQuery: '',
  filterStatus: 'all',
  filterCategory: 'all',
  sortField: null,
  sortDir: 'desc',
  perPage: 2,
  showCutLine: true,
  excludeDuplicates: true,
  isPro: isProUnlocked(),
};

// DOM References
const $ = (id) => document.getElementById(id);

const els = {
  planBadge: $('planBadge'),
  quotaHint: $('quotaHint'),
  dropZone: $('dropZone'),
  fileInput: $('fileInput'),
  btnSelectFiles: $('btnSelectFiles'),
  btnLoadDemo: $('btnLoadDemo'),
  btnEmptyDemo: $('btnEmptyDemo'),
  parseProgressWrap: $('parseProgressWrap'),
  parseProgressText: $('parseProgressText'),
  parseProgressPct: $('parseProgressPct'),
  parseProgressBar: $('parseProgressBar'),
  duplicateBanner: $('duplicateBanner'),
  duplicateBannerText: $('duplicateBannerText'),
  btnRemoveDuplicates: $('btnRemoveDuplicates'),
  conciergeBanner: $('conciergeBanner'),
  conciergeBannerText: $('conciergeBannerText'),
  btnCopyConciergeEmail: $('btnCopyConciergeEmail'),
  kpiTotalAmount: $('kpiTotalAmount'),
  kpiExTaxSub: $('kpiExTaxSub'),
  kpiTaxAmount: $('kpiTaxAmount'),
  kpiTaxRateSub: $('kpiTaxRateSub'),
  kpiValidCount: $('kpiValidCount'),
  kpiCategorySub: $('kpiCategorySub'),
  kpiAlertCard: $('kpiAlertCard'),
  kpiAlertCount: $('kpiAlertCount'),
  kpiAlertSub: $('kpiAlertSub'),
  categorySection: $('categorySection'),
  categoryBar: $('categoryBar'),
  categoryLegend: $('categoryLegend'),
  tabLedger: $('tabLedger'),
  tabPrint: $('tabPrint'),
  tabLedgerCount: $('tabLedgerCount'),
  tabPrintPages: $('tabPrintPages'),
  ledgerControls: $('ledgerControls'),
  printControls: $('printControls'),
  metaBar: $('metaBar'),
  inputReportTitle: $('inputReportTitle'),
  inputApplicant: $('inputApplicant'),
  inputDepartment: $('inputDepartment'),
  searchInput: $('searchInput'),
  filterStatus: $('filterStatus'),
  filterCategory: $('filterCategory'),
  btnLayout2Up: $('btnLayout2Up'),
  btnLayout4Up: $('btnLayout4Up'),
  layout4ProTag: $('layout4ProTag'),
  chkCutLine: $('chkCutLine'),
  chkExcludeDup: $('chkExcludeDup'),
  viewLedger: $('viewLedger'),
  viewPrint: $('viewPrint'),
  emptyState: $('emptyState'),
  tableWrap: $('tableWrap'),
  ledgerTbody: $('ledgerTbody'),
  printEmptyState: $('printEmptyState'),
  a4PreviewGrid: $('a4PreviewGrid'),
  actionBar: $('actionBar'),
  actionSummary: $('actionSummary'),
  btnClearAll: $('btnClearAll'),
  btnExportZip: $('btnExportZip'),
  btnExportZipLabel: $('btnExportZipLabel'),
  zipProTag: $('zipProTag'),
  btnExportExcel: $('btnExportExcel'),
  btnExportPdf: $('btnExportPdf'),
  btnExportPdfLabel: $('btnExportPdfLabel'),
  proModal: $('proModal'),
  proLimitNotice: $('proLimitNotice'),
  btnOpenProTop: $('btnOpenProTop'),
  btnOpenProCard: $('btnOpenProCard'),
  btnOpenProFooter: $('btnOpenProFooter'),
  btnCloseProModal: $('btnCloseProModal'),
  btnCopyModalEmail: $('btnCopyModalEmail'),
  urgentPassBox: $('urgentPassBox'),
  urgentPassSub: $('urgentPassSub'),
  btnUrgentPass: $('btnUrgentPass'),
  urgentConfirmBox: $('urgentConfirmBox'),
  btnConfirmUrgentPass: $('btnConfirmUrgentPass'),
  btnCancelUrgentPass: $('btnCancelUrgentPass'),
  inputLicenseKey: $('inputLicenseKey'),
  btnActivateKey: $('btnActivateKey'),
  activateMsg: $('activateMsg'),
  previewModal: $('previewModal'),
  previewModalTitle: $('previewModalTitle'),
  previewModalSub: $('previewModalSub'),
  previewModalImg: $('previewModalImg'),
  btnClosePreview: $('btnClosePreview'),
  btnCopyEmail: $('btnCopyEmail'),
  coffeeTipCard: $('coffeeTipCard'),
  coffeeTipTitle: $('coffeeTipTitle'),
  btnCloseCoffeeTip: $('btnCloseCoffeeTip'),
  btnShowCoffeeQr: $('btnShowCoffeeQr'),
  coffeeQrPanel: $('coffeeQrPanel'),
  btnCoffeeOpenPro: $('btnCoffeeOpenPro'),
  toast: $('toast'),
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2800);
}

function formatMoney(n) {
  const num = Number(n) || 0;
  return `¥${num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let urgentCountdownTimer = null;

function resetUrgentConfirmUI() {
  clearInterval(urgentCountdownTimer);
  urgentCountdownTimer = null;
  els.urgentConfirmBox.classList.add('hidden');
  els.btnConfirmUrgentPass.disabled = true;
  els.btnConfirmUrgentPass.textContent = '请稍候确认 (3s)';
}

function updatePlanUI() {
  const mode = getPlanMode();
  state.isPro = mode !== 'free';

  els.planBadge.classList.remove('pro', 'urgent');
  els.zipProTag.classList.toggle('hidden', state.isPro);
  els.layout4ProTag.classList.toggle('hidden', state.isPro);

  if (mode === 'pro_permanent') {
    els.planBadge.textContent = 'Pro 永久版已激活';
    els.planBadge.classList.add('pro');
    els.btnOpenProTop.textContent = 'Pro 永久版 ✓';
    els.quotaHint.textContent = '当前 Pro 永久版：无限批量 · 规范重命名 ZIP · A4 四拼全部已解锁';
    els.btnOpenProCard.classList.add('hidden');
    els.urgentPassBox.classList.add('hidden');
    els.coffeeTipCard.classList.add('hidden');
  } else if (mode === 'pro_urgent') {
    const untilDate = new Date(getUrgentPassUntil()).toLocaleDateString('zh-CN');
    els.planBadge.textContent = '7天应急通道已解锁';
    els.planBadge.classList.add('urgent');
    els.btnOpenProTop.textContent = '应急 Pro 生效中 ✓';
    els.quotaHint.textContent = `当前 7 天应急通道生效中（至 ${untilDate}）：无限批量 · ZIP 重命名 · A4 四拼已解锁`;
    els.btnOpenProCard.classList.remove('hidden');
    els.btnOpenProCard.textContent = '输入永久激活码 →';
    els.urgentPassBox.classList.remove('hidden');
    els.urgentPassSub.textContent = `本机 7 天应急通道已生效（至 ${untilDate}）。如已发截图至邮箱，可在下方输入跨设备永久激活码。`;
    els.btnUrgentPass.classList.add('hidden');
    els.coffeeTipCard.classList.add('hidden');
  } else {
    els.planBadge.textContent = '免费体验版';
    els.btnOpenProTop.textContent = '解锁无限版 ¥9.9';
    els.quotaHint.textContent = `当前免费体验额度：单批最多 ${getFreeLimit()} 张真实发票（样例不限）`;
    els.btnOpenProCard.classList.remove('hidden');
    els.btnOpenProCard.textContent = '升级 ¥9.9 永久无限 →';
    els.urgentPassBox.classList.remove('hidden');
    els.urgentPassSub.textContent = '微信扫码赞赏 ¥9.9 后，可立即自助解锁本机 7 天应急通道（含无限批量 / ZIP 重命名 / A4 四拼）';
    els.btnUrgentPass.classList.remove('hidden');
  }
}

function openProModal(noticeText = '') {
  if (noticeText) {
    els.proLimitNotice.textContent = noticeText;
    els.proLimitNotice.classList.remove('hidden');
  } else {
    els.proLimitNotice.classList.add('hidden');
  }
  resetUrgentConfirmUI();
  els.activateMsg.textContent = '';
  els.activateMsg.className = 'activate-msg';
  els.proModal.classList.remove('hidden');
}

function closeProModal() {
  resetUrgentConfirmUI();
  els.proModal.classList.add('hidden');
}

function setInvoices(rawList) {
  state.invoices = annotateDuplicates(rawList);
  renderAll();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
}

function measureImageAspect(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve(img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1.4);
    };
    img.onerror = () => resolve(1.4);
    img.src = dataUrl;
  });
}

async function parseImageReceiptFile(file) {
  const arrayBuffer = await file.arrayBuffer();
  const imageBytes = new Uint8Array(arrayBuffer.slice(0));
  const previewDataUrl = await readFileAsDataUrl(file);
  const aspectRatio = await measureImageAspect(previewDataUrl);
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.(jpe?g|png)$/i, '');

  let inferredDate = normalizeDate(baseName);
  if (!inferredDate) {
    const compactMatch = baseName.match(/(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
    if (compactMatch) {
      inferredDate = `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
    }
  }

  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    fileName: file.name,
    invoiceType: '图片收据/截图',
    invoiceCode: '',
    invoiceNo: '',
    date: inferredDate,
    buyer: '',
    buyerTaxId: '',
    seller: baseName.slice(0, 28) || '图片收据（点击编辑金额）',
    sellerTaxId: '',
    itemName: '图片收据/报销凭证（支持 A4 拼版打印 & 规范重命名）',
    amountExTax: 0,
    taxAmount: 0,
    totalAmount: 0,
    category: classifyInvoice('', baseName, baseName),
    confidence: 'review',
    isDemo: false,
    pdfBytes: null,
    imageBytes,
    imageMime: file.type || (lower.endsWith('.png') ? 'image/png' : 'image/jpeg'),
    arrayBuffer,
    rawFile: file,
    previewDataUrl,
    aspectRatio,
  };
}

async function handlePdfFiles(fileList) {
  const supportedFiles = [...fileList].filter((f) => {
    const lower = f.name.toLowerCase();
    return (
      f.type === 'application/pdf' ||
      f.type === 'image/jpeg' ||
      f.type === 'image/png' ||
      lower.endsWith('.pdf') ||
      lower.endsWith('.ofd') ||
      lower.endsWith('.xml') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png')
    );
  });
  if (supportedFiles.length === 0) {
    showToast('请拖入 PDF、OFD、数电 XML 或图片收据（JPG/PNG）文件');
    return;
  }

  // Remove existing demo items when importing real files
  const existingReal = state.invoices.filter((i) => !i.isDemo);
  const freeLimit = getFreeLimit();
  let filesToParse = supportedFiles;
  let hitLimit = false;

  if (!state.isPro && existingReal.length + supportedFiles.length > freeLimit) {
    const allowed = Math.max(0, freeLimit - existingReal.length);
    filesToParse = supportedFiles.slice(0, allowed);
    hitLimit = true;
    if (allowed === 0) {
      openProModal(`免费版单批最多支持 ${freeLimit} 张真实发票，您已达上限。微信赞赏 ¥9.9 即可立即开启本机 7 天应急通道或获取跨设备永久 Pro！`);
      return;
    }
  }

  els.parseProgressWrap.classList.remove('hidden');
  const parsedBatch = [];

  for (let i = 0; i < filesToParse.length; i++) {
    const file = filesToParse[i];
    const lower = file.name.toLowerCase();
    const pct = Math.round(((i + 1) / filesToParse.length) * 100);
    els.parseProgressText.textContent = `正在本地解析 (${i + 1}/${filesToParse.length})：${file.name}`;
    els.parseProgressPct.textContent = `${pct}%`;
    els.parseProgressBar.style.width = `${pct}%`;

    try {
      let parsed;
      if (lower.endsWith('.ofd')) {
        parsed = await parseOfdFile(file);
      } else if (lower.endsWith('.xml')) {
        parsed = await parseXmlFile(file);
      } else if (
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.png') ||
        file.type === 'image/jpeg' ||
        file.type === 'image/png'
      ) {
        parsed = await parseImageReceiptFile(file);
      } else {
        parsed = await parsePdfFile(file, pdfjsLib);
      }
      parsed.rawFile = file;
      parsedBatch.push(parsed);
    } catch (err) {
      console.error('Invoice parse error:', file.name, err);
      parsedBatch.push({
        id: `err_${Date.now()}_${i}`,
        fileName: file.name,
        invoiceType: '待核对发票',
        invoiceCode: '',
        invoiceNo: '',
        date: '',
        buyer: '',
        buyerTaxId: '',
        seller: '无法自动读取文本（可能为纯扫描图或损坏文件）',
        sellerTaxId: '',
        itemName: file.name.replace(/\.(pdf|ofd|xml|jpe?g|png)$/i, ''),
        amountExTax: 0,
        taxAmount: 0,
        totalAmount: 0,
        category: '其他费用',
        confidence: 'review',
        isDemo: false,
        pdfBytes: null,
        rawFile: file,
        previewDataUrl: '',
        aspectRatio: 1.6,
      });
    }
  }

  setTimeout(() => {
    els.parseProgressWrap.classList.add('hidden');
    els.parseProgressBar.style.width = '0%';
  }, 350);

  setInvoices([...existingReal, ...parsedBatch]);

  if (hitLimit) {
    openProModal(`已为您免费解析前 ${freeLimit} 张真实发票，剩余 ${supportedFiles.length - filesToParse.length} 张需要解锁 ¥9.9 Pro（急用可微信扫码后立即开启 7 天应急通道）以取消批量限制。`);
  } else {
    showToast(`已在本地完成 ${parsedBatch.length} 个发票/收据文件解析`);
  }
}

function getFilteredInvoices() {
  let list = [...state.invoices];
  const q = state.searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter((i) =>
      [i.seller, i.invoiceNo, i.itemName, i.fileName, i.category, i.date]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }
  if (state.filterStatus !== 'all') {
    list = list.filter((i) => i.status === state.filterStatus);
  }
  if (state.filterCategory !== 'all') {
    list = list.filter((i) => i.category === state.filterCategory);
  }
  if (state.sortField) {
    const dir = state.sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      const va = a[state.sortField];
      const vb = b[state.sortField];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va || '').localeCompare(String(vb || '')) * dir;
    });
  }
  return list;
}

function renderAll() {
  const all = state.invoices;
  const valid = all.filter((i) => !i.isDuplicate);
  const dups = all.filter((i) => i.isDuplicate);
  const reviews = all.filter((i) => !i.isDuplicate && i.status === 'review');

  const totalAmount = valid.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0);
  const totalExTax = valid.reduce((s, i) => s + (Number(i.amountExTax) || 0), 0);
  const totalTax = valid.reduce((s, i) => s + (Number(i.taxAmount) || 0), 0);
  const taxRatio = totalExTax > 0 ? (totalTax / totalExTax) * 100 : 0;

  const uniqueCats = new Set(valid.map((i) => i.category));

  // KPIs
  els.kpiTotalAmount.textContent = formatMoney(totalAmount);
  els.kpiExTaxSub.textContent = `不含税 ${formatMoney(totalExTax)}`;
  els.kpiTaxAmount.textContent = formatMoney(totalTax);
  els.kpiTaxRateSub.textContent = `综合税负 ${taxRatio.toFixed(1)}%`;
  els.kpiValidCount.textContent = `${valid.length} 张`;
  els.kpiCategorySub.textContent = `覆盖 ${uniqueCats.size} 个费用分类`;

  const alertTotal = dups.length + reviews.length;
  els.kpiAlertCount.textContent = `${alertTotal} 条`;
  if (dups.length > 0) {
    els.kpiAlertCard.classList.add('danger-state');
    els.kpiAlertSub.textContent = `${dups.length} 张重复预警${reviews.length ? ` · ${reviews.length} 张待核对` : ''}`;
    els.duplicateBanner.classList.remove('hidden');
    els.duplicateBannerText.textContent = `检测到 ${dups.length} 张重复发票（发票号码重复），导出报销单与 A4 打印件时默认已为您自动拦截防重复报销。`;
  } else if (reviews.length > 0) {
    els.kpiAlertCard.classList.remove('danger-state');
    els.kpiAlertSub.textContent = `${reviews.length} 张建议人工核对字段`;
    els.duplicateBanner.classList.add('hidden');
  } else {
    els.kpiAlertCard.classList.remove('danger-state');
    els.kpiAlertSub.textContent = all.length ? '全部发票校验通过' : '全部状态正常';
    els.duplicateBanner.classList.add('hidden');
  }

  // Tier 3 Concierge OCR upsell banner when any invoice needs manual review (e.g. scanned PDF / receipt image)
  if (reviews.length > 0) {
    els.conciergeBanner.classList.remove('hidden');
    els.conciergeBannerText.innerHTML = `检测到 <strong>${reviews.length} 张待核对/纯扫描图凭证</strong>。纯扫描图发票 / 50+ 张杂乱发票代整理：发至 <code>zid.liu11@gmail.com</code>，<strong>¥19.9 起 30 分钟代出标准 Excel + A4 打印件（先验表再付款）</strong>。`;
  } else {
    els.conciergeBanner.classList.add('hidden');
  }

  // Tabs & Action Bar visibility
  const printableList = state.excludeDuplicates ? valid : all;
  const pageCount = printableList.length ? Math.ceil(printableList.length / state.perPage) : 0;
  els.tabLedgerCount.textContent = `${all.length}`;
  els.tabPrintPages.textContent = `${pageCount} 页`;

  const hasData = all.length > 0;
  els.categorySection.classList.toggle('hidden', !hasData);
  els.metaBar.classList.toggle('hidden', !hasData);
  els.actionBar.classList.toggle('hidden', !hasData);
  els.emptyState.classList.toggle('hidden', hasData);
  els.tableWrap.classList.toggle('hidden', !hasData);
  els.printEmptyState.classList.toggle('hidden', hasData);

  els.actionSummary.textContent = `有效报销 ${valid.length} 张 · 合计 ${formatMoney(totalAmount)}${dups.length ? `（已自动排除 ${dups.length} 张重复票）` : ''}`;
  els.btnExportPdfLabel.textContent = `导出 A4 ${state.perPage === 4 ? '四拼' : '双拼'}打印 PDF（${pageCount} 页）`;

  renderCategoryBreakdown(valid, totalAmount);
  renderLedgerTable();
  renderPrintPreview(printableList);
}

function renderCategoryBreakdown(validList, totalAmount) {
  if (validList.length === 0) {
    els.categoryBar.innerHTML = '';
    els.categoryLegend.innerHTML = '';
    return;
  }

  const totals = new Map();
  for (const inv of validList) {
    totals.set(inv.category, (totals.get(inv.category) || 0) + (Number(inv.totalAmount) || 0));
  }

  const ordered = CATEGORIES.map((c) => ({
    ...c,
    amount: totals.get(c.id) || 0,
  })).filter((c) => c.amount > 0);

  els.categoryBar.innerHTML = ordered
    .map((c) => {
      const pct = totalAmount > 0 ? (c.amount / totalAmount) * 100 : 0;
      return `<div class="stacked-seg" style="width:${pct.toFixed(2)}%;background:${c.color}" title="${c.id} ${formatMoney(c.amount)} (${pct.toFixed(1)}%)"></div>`;
    })
    .join('');

  els.categoryLegend.innerHTML = ordered
    .map((c) => {
      const pct = totalAmount > 0 ? (c.amount / totalAmount) * 100 : 0;
      return `
        <div class="legend-item">
          <span class="legend-dot" style="background:${c.color}"></span>
          <span>${c.id}</span>
          <span class="legend-amt tabular">${formatMoney(c.amount)}</span>
          <span class="tabular">(${pct.toFixed(1)}%)</span>
        </div>
      `;
    })
    .join('');
}

function renderLedgerTable() {
  const rows = getFilteredInvoices();
  if (rows.length === 0 && state.invoices.length > 0) {
    els.ledgerTbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:32px;color:#64748B;">没有匹配当前筛选条件的发票</td></tr>`;
    return;
  }

  const catOptionsHtml = (selected) =>
    CATEGORIES.map(
      (c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.id}</option>`
    ).join('');

  els.ledgerTbody.innerHTML = rows
    .map((inv, idx) => {
      const statusHtml = inv.isDuplicate
        ? `<span class="status-badge status-duplicate" title="与第 ${inv.duplicateOf} 张发票号码重复">重复预警 #${inv.duplicateOf}</span>`
        : inv.status === 'review'
        ? `<span class="status-badge status-review">待核对</span>`
        : `<span class="status-badge status-valid">有效</span>`;

      return `
        <tr class="${inv.isDuplicate ? 'row-duplicate' : ''}" data-id="${inv.id}">
          <td class="col-idx">${idx + 1}</td>
          <td>${statusHtml}</td>
          <td>
            <select class="cat-select" data-action="category" data-id="${inv.id}">
              ${catOptionsHtml(inv.category)}
            </select>
          </td>
          <td class="col-date">${escapeHtml(inv.date || '-')}</td>
          <td class="col-no" title="${escapeHtml(inv.invoiceNo || '未识别')}">${escapeHtml(inv.invoiceNo || '待核对')}</td>
          <td class="seller-cell">
            <div class="seller-name" title="${escapeHtml(inv.seller)}">${escapeHtml(inv.seller)}</div>
            <div class="item-sub" title="${escapeHtml(inv.itemName)}">${escapeHtml(inv.itemName)}</div>
          </td>
          <td class="col-num">${formatMoney(inv.amountExTax)}</td>
          <td class="col-num">${formatMoney(inv.taxAmount)}</td>
          <td class="col-num">
            <input
              type="number"
              step="0.01"
              class="inline-input total-strong"
              data-action="totalAmount"
              data-id="${inv.id}"
              value="${Number(inv.totalAmount || 0).toFixed(2)}"
              aria-label="编辑价税合计"
            />
          </td>
          <td>
            <div class="row-actions">
              <button type="button" class="icon-btn" data-action="preview" data-id="${inv.id}" title="预览原票">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
              <button type="button" class="icon-btn del" data-action="delete" data-id="${inv.id}" title="移除此条">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderPrintPreview(printableList) {
  if (printableList.length === 0) {
    els.a4PreviewGrid.innerHTML = '';
    return;
  }

  const per = state.perPage;
  const pages = [];
  for (let i = 0; i < printableList.length; i += per) {
    pages.push(printableList.slice(i, i + per));
  }

  els.a4PreviewGrid.innerHTML = pages
    .map((chunk, pIdx) => {
      const slotsHtml = Array.from({ length: per })
        .map((_, sIdx) => {
          const inv = chunk[sIdx];
          if (!inv) return `<div class="a4-slot"></div>`;
          if (inv.previewDataUrl) {
            return `<div class="a4-slot" title="${escapeHtml(inv.seller)} ${formatMoney(inv.totalAmount)}"><img src="${inv.previewDataUrl}" alt="${escapeHtml(inv.fileName)}" /></div>`;
          }
          return `<div class="a4-slot" style="font-size:11px;color:#64748B;padding:12px;text-align:center;">${escapeHtml(inv.seller)}<br/>${formatMoney(inv.totalAmount)}</div>`;
        })
        .join('');

      const cutLines = state.showCutLine
        ? `<div class="a4-cut-h"></div>${per === 4 ? '<div class="a4-cut-v"></div>' : ''}`
        : '';

      return `
        <div class="a4-sheet-wrap">
          <div class="a4-sheet layout-${per}">
            ${slotsHtml}
            ${cutLines}
          </div>
          <div class="a4-page-label tabular">第 ${pIdx + 1} / ${pages.length} 页（含 ${chunk.length} 张发票）</div>
        </div>
      `;
    })
    .join('');
}

function switchTab(tab) {
  state.activeTab = tab;
  const isLedger = tab === 'ledger';
  els.tabLedger.classList.toggle('active', isLedger);
  els.tabPrint.classList.toggle('active', !isLedger);
  els.tabLedger.setAttribute('aria-selected', String(isLedger));
  els.tabPrint.setAttribute('aria-selected', String(!isLedger));
  els.viewLedger.classList.toggle('hidden', !isLedger);
  els.viewPrint.classList.toggle('hidden', isLedger);
  els.ledgerControls.classList.toggle('hidden', !isLedger);
  els.printControls.classList.toggle('hidden', isLedger);
}

// Initialize category filter dropdown
function initCategoryFilter() {
  els.filterCategory.innerHTML =
    `<option value="all">全部分类</option>` +
    CATEGORIES.map((c) => `<option value="${c.id}">${c.id}</option>`).join('');
}

// Event Bindings
function bindEvents() {
  els.btnSelectFiles.addEventListener('click', (e) => {
    e.stopPropagation();
    els.fileInput.click();
  });

  els.dropZone.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    els.fileInput.click();
  });

  els.fileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) {
      handlePdfFiles(e.target.files);
      e.target.value = '';
    }
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    els.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    els.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropZone.classList.remove('drag-over');
    });
  });

  els.dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) {
      handlePdfFiles(e.dataTransfer.files);
    }
  });

  const loadDemo = (e) => {
    if (e) e.stopPropagation();
    setInvoices(buildDemoInvoices());
    showToast('已载入 8 张真实样例发票（自动捕获 1 张滴滴重复发票预警！）');
  };
  els.btnLoadDemo.addEventListener('click', loadDemo);
  els.btnEmptyDemo.addEventListener('click', loadDemo);

  els.btnRemoveDuplicates.addEventListener('click', () => {
    const before = state.invoices.length;
    const cleaned = state.invoices.filter((i) => !i.isDuplicate);
    setInvoices(cleaned);
    showToast(`已一键清除 ${before - cleaned.length} 张重复发票`);
  });

  els.tabLedger.addEventListener('click', () => switchTab('ledger'));
  els.tabPrint.addEventListener('click', () => switchTab('print'));

  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderLedgerTable();
  });

  els.filterStatus.addEventListener('change', (e) => {
    state.filterStatus = e.target.value;
    renderLedgerTable();
  });

  els.filterCategory.addEventListener('change', (e) => {
    state.filterCategory = e.target.value;
    renderLedgerTable();
  });

  document.querySelectorAll('th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const field = th.dataset.sort;
      if (state.sortField === field) {
        state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      } else {
        state.sortField = field;
        state.sortDir = 'desc';
      }
      renderLedgerTable();
    });
  });

  // Table delegated interactions (category change, inline total edit, preview, delete)
  els.ledgerTbody.addEventListener('change', (e) => {
    const target = e.target;
    const id = target.dataset.id;
    const action = target.dataset.action;
    if (!id || !action) return;

    const updated = state.invoices.map((inv) => {
      if (inv.id !== id) return inv;
      if (action === 'category') return { ...inv, category: target.value };
      if (action === 'totalAmount') {
        const newTotal = normalizeAmount(target.value);
        const newExTax = Math.max(0, Math.round((newTotal - inv.taxAmount) * 100) / 100);
        return { ...inv, totalAmount: newTotal, amountExTax: newExTax };
      }
      return inv;
    });
    setInvoices(updated);
  });

  els.ledgerTbody.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    const inv = state.invoices.find((i) => i.id === id);
    if (!inv) return;

    if (action === 'delete') {
      setInvoices(state.invoices.filter((i) => i.id !== id));
      showToast('已移除该条发票');
    } else if (action === 'preview') {
      if (!inv.previewDataUrl) {
        showToast('该发票暂无可视化预览');
        return;
      }
      els.previewModalTitle.textContent = inv.seller;
      const taxInfo = inv.sellerTaxId ? ` · 销方税号：${inv.sellerTaxId}` : '';
      els.previewModalSub.textContent = `${inv.invoiceType} · 号码：${inv.invoiceNo || '待核对'}${taxInfo} · 价税合计：${formatMoney(inv.totalAmount)}`;
      els.previewModalImg.src = inv.previewDataUrl;
      els.previewModal.classList.remove('hidden');
    }
  });

  // Print controls
  els.btnLayout2Up.addEventListener('click', () => {
    state.perPage = 2;
    els.btnLayout2Up.classList.add('active');
    els.btnLayout4Up.classList.remove('active');
    renderAll();
  });

  els.btnLayout4Up.addEventListener('click', () => {
    if (!state.isPro) {
      openProModal('「A4 四拼（4张/页）」为 Pro 省纸排版功能：解锁 Pro 即可开启 A4 四拼、一键规范重命名打包 (.zip) 与无限张数批量导入！');
      return;
    }
    state.perPage = 4;
    els.btnLayout4Up.classList.add('active');
    els.btnLayout2Up.classList.remove('active');
    renderAll();
  });

  els.chkCutLine.addEventListener('change', (e) => {
    state.showCutLine = e.target.checked;
    renderAll();
  });

  els.chkExcludeDup.addEventListener('change', (e) => {
    state.excludeDuplicates = e.target.checked;
    renderAll();
  });

  // Export Actions
  els.btnClearAll.addEventListener('click', () => {
    setInvoices([]);
    showToast('已清空当前工作台');
  });

  // Tier 1: Non-blocking post-export warm coffee tip toast/card (never hijacks screen after export!)
  let exportSupportShown = false;
  function promptSupportAfterExport(kindLabel) {
    if (state.isPro || exportSupportShown) return;
    exportSupportShown = true;
    setTimeout(() => {
      if (state.isPro) return;
      els.coffeeTipTitle.textContent = `🎉 ${kindLabel}已保存至本地！`;
      els.coffeeQrPanel.classList.add('hidden');
      els.coffeeTipCard.classList.remove('hidden');
    }, 650);
  }

  els.btnShowCoffeeQr.addEventListener('click', () => {
    els.coffeeQrPanel.classList.toggle('hidden');
  });
  els.btnCloseCoffeeTip.addEventListener('click', () => {
    els.coffeeTipCard.classList.add('hidden');
  });
  els.btnCoffeeOpenPro.addEventListener('click', () => {
    els.coffeeTipCard.classList.add('hidden');
    openProModal();
  });

  els.btnExportZip.addEventListener('click', async () => {
    if (!state.isPro) {
      openProModal('「一键规范重命名打包 (.zip)」为 Pro 效率功能：解锁 Pro 即可批量按「日期_销售方_金额_票号」规范重命名打包 ZIP，同时解锁 A4 四拼与无限张数批量导入！');
      return;
    }
    els.btnExportZip.disabled = true;
    const oldLabel = els.btnExportZipLabel.textContent;
    els.btnExportZipLabel.textContent = '正在本地打包 ZIP...';
    try {
      const res = await exportRenamedZip(state.invoices, {
        excludeDuplicates: state.excludeDuplicates,
      });
      showToast(`已规范重命名并打包 ${res.count} 个真实发票文件 (.zip)`);
    } catch (err) {
      showToast(err.message || '打包 ZIP 失败');
    } finally {
      els.btnExportZip.disabled = false;
      els.btnExportZipLabel.textContent = oldLabel;
    }
  });

  els.btnExportExcel.addEventListener('click', () => {
    try {
      exportReimbursementExcel(state.invoices, {
        reportTitle: els.inputReportTitle.value.trim() || '费用报销电子发票汇总表',
        applicant: els.inputApplicant.value.trim(),
        department: els.inputDepartment.value.trim(),
        excludeDuplicates: state.excludeDuplicates,
        isPro: state.isPro,
      });
      showToast('财务三表 Excel 已导出（含明细台账 + 分类汇总 + 查重核查）');
      promptSupportAfterExport('财务三表 Excel ');
    } catch (err) {
      showToast(`导出 Excel 失败：${err.message}`);
    }
  });

  els.btnExportPdf.addEventListener('click', async () => {
    els.btnExportPdf.disabled = true;
    const oldLabel = els.btnExportPdfLabel.textContent;
    els.btnExportPdfLabel.textContent = '正在本地合成 A4 PDF...';
    try {
      await exportA4ImposedPdf(state.invoices, {
        perPage: state.perPage,
        showCutLine: state.showCutLine,
        excludeDuplicates: state.excludeDuplicates,
      });
      showToast(`已生成并下载 A4 ${state.perPage === 4 ? '四拼' : '双拼'}打印版 PDF`);
      promptSupportAfterExport(`A4 ${state.perPage === 4 ? '四拼' : '双拼'}打印版 PDF `);
    } catch (err) {
      showToast(`导出 PDF 失败：${err.message}`);
    } finally {
      els.btnExportPdf.disabled = false;
      els.btnExportPdfLabel.textContent = oldLabel;
    }
  });

  // Pro Modal & Activation
  [els.btnOpenProTop, els.btnOpenProCard, els.btnOpenProFooter].forEach((b) =>
    b.addEventListener('click', () => openProModal())
  );
  els.btnCloseProModal.addEventListener('click', closeProModal);
  els.proModal.addEventListener('click', (e) => {
    if (e.target === els.proModal) closeProModal();
  });

  // Tier 2: Urgent 7-day honor pass with honest 3-second confirmation countdown
  els.btnUrgentPass.addEventListener('click', () => {
    els.urgentConfirmBox.classList.remove('hidden');
    clearInterval(urgentCountdownTimer);
    let remain = 3;
    els.btnConfirmUrgentPass.disabled = true;
    els.btnConfirmUrgentPass.textContent = `请稍候确认 (${remain}s)`;
    urgentCountdownTimer = setInterval(() => {
      remain -= 1;
      if (remain <= 0) {
        clearInterval(urgentCountdownTimer);
        urgentCountdownTimer = null;
        els.btnConfirmUrgentPass.disabled = false;
        els.btnConfirmUrgentPass.textContent = '确认已赞赏 ¥9.9 · 立即解锁 7 天应急通道';
      } else {
        els.btnConfirmUrgentPass.textContent = `请稍候确认 (${remain}s)`;
      }
    }, 1000);
  });

  els.btnCancelUrgentPass.addEventListener('click', resetUrgentConfirmUI);

  els.btnConfirmUrgentPass.addEventListener('click', () => {
    if (els.btnConfirmUrgentPass.disabled) return;
    activateUrgentPass(7);
    resetUrgentConfirmUI();
    updatePlanUI();
    els.activateMsg.textContent = '感谢支持！已解锁本机 7 天应急通道（无限批量、ZIP 规范重命名、A4 四拼全部可用）。';
    els.activateMsg.className = 'activate-msg ok';
    showToast('本机 7 天应急通道已解锁！');
    setTimeout(closeProModal, 1100);
  });

  els.btnActivateKey.addEventListener('click', () => {
    const key = els.inputLicenseKey.value.trim();
    if (saveLicenseKey(key)) {
      updatePlanUI();
      els.activateMsg.textContent = '激活成功！已永久解锁无限批量处理、ZIP 重命名、A4 四拼与完整财务表头功能。';
      els.activateMsg.className = 'activate-msg ok';
      showToast('票汇 Pro 永久版已激活！');
      setTimeout(closeProModal, 1100);
    } else {
      els.activateMsg.textContent = '激活码格式有误或校验未通过，请核对大小写后重试（格式如 PHPRO-XXXX-XXXX-XXXX）。';
      els.activateMsg.className = 'activate-msg err';
    }
  });

  // Preview modal close
  els.btnClosePreview.addEventListener('click', () => els.previewModal.classList.add('hidden'));
  els.previewModal.addEventListener('click', (e) => {
    if (e.target === els.previewModal) els.previewModal.classList.add('hidden');
  });

  // Copy studio contact email (footer, concierge banner, modal)
  const copyStudioEmail = async () => {
    try {
      await navigator.clipboard.writeText('zid.liu11@gmail.com');
      showToast('已复制联系邮箱：zid.liu11@gmail.com');
    } catch {
      showToast('联系邮箱：zid.liu11@gmail.com');
    }
  };
  [els.btnCopyEmail, els.btnCopyConciergeEmail, els.btnCopyModalEmail].forEach((b) =>
    b.addEventListener('click', copyStudioEmail)
  );
}

initCategoryFilter();
updatePlanUI();
bindEvents();
renderAll();
