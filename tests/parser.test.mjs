import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { parseInvoiceText, annotateDuplicates, classifyInvoice } from '../src/parser.js';
import { parseTaxXmlText, parseOfdArrayBuffer } from '../src/ofdXmlParser.js';
import {
  FREE_REAL_LIMIT,
  activateUrgentPass,
  computeChecksum,
  getFreeLimit,
  getPlanMode,
  isProUnlocked,
  isUrgentPassActive,
  saveLicenseKey,
  verifyLicenseKey,
} from '../src/license.js';
import { buildRenamedInvoiceFilename } from '../src/exporter.js';

// 1. Test 数电普通发票 parsing
const sampleShudian = `
电子发票（普通发票）
发票号码：26312000000184920311
开票日期：2026年11月28日
购买方信息 名称：上海星辰科技有限公司 统一社会信用代码：91310000MA1K39XX88
销售方信息 名称：滴滴出行科技有限公司 统一社会信用代码：911201163409833307
*运输服务*客运服务费 141.75 3% 4.25
合 计 ¥141.75 ¥4.25
价税合计（大写）壹佰肆拾陆圆整 （小写）¥146.00
`;

const r1 = parseInvoiceText(sampleShudian, [], 'didi.pdf');
assert.equal(r1.invoiceType, '数电普通发票');
assert.equal(r1.invoiceNo, '26312000000184920311');
assert.equal(r1.date, '2026-11-28');
assert.equal(r1.buyer, '上海星辰科技有限公司');
assert.equal(r1.seller, '滴滴出行科技有限公司');
assert.equal(r1.amountExTax, 141.75);
assert.equal(r1.taxAmount, 4.25);
assert.equal(r1.totalAmount, 146.00);
assert.equal(r1.category, '交通出行');
assert.equal(r1.confidence, 'verified');

// 2. Test 传统增值税电子专用发票 parsing
const sampleVat = `
增值税电子专用发票
发票代码：031002200111
发票号码：48291034
开票日期：2026年12月01日
名 称：杭州创新智能有限公司
名 称：北京中关村亚朵酒店管理有限公司
*住宿服务*商务大床房
合 计 ¥1113.21 ¥66.79
价税合计（大写）壹仟壹佰捌拾圆整 (小写)￥1,180.00
`;

const r2 = parseInvoiceText(sampleVat, [], 'hotel.pdf');
assert.equal(r2.invoiceType, '增值税电子专票');
assert.equal(r2.invoiceCode, '031002200111');
assert.equal(r2.invoiceNo, '48291034');
assert.equal(r2.date, '2026-12-01');
assert.equal(r2.seller, '北京中关村亚朵酒店管理有限公司');
assert.equal(r2.totalAmount, 1180.00);
assert.equal(r2.category, '酒店住宿');

// 3. Test 铁路电子客票 parsing
const sampleRail = `
电子发票（铁路电子客票）
发票号码：26119000000492018472
开票日期：2026年11月29日
上海虹桥站 - 北京南站
票价：￥662.00
`;
const r3 = parseInvoiceText(sampleRail, [], 'rail.pdf');
assert.equal(r3.invoiceType, '铁路电子客票');
assert.equal(r3.totalAmount, 662.00);
assert.equal(r3.seller, '中国国家铁路集团有限公司');
assert.equal(r3.category, '交通出行');

// 4. Test duplicate detection
const annotated = annotateDuplicates([r1, r2, { ...r1, fileName: 'didi_dup.pdf' }]);
assert.equal(annotated[0].isDuplicate, false);
assert.equal(annotated[1].isDuplicate, false);
assert.equal(annotated[2].isDuplicate, true);
assert.equal(annotated[2].duplicateOf, 1);
assert.equal(annotated[2].status, 'duplicate');

// 5. Test offline license key verification
const check = computeChecksum('A7K9', '2M4P');
const validKey = `PHPRO-A7K9-2M4P-${check}`;
assert.equal(verifyLicenseKey(validKey), true);
assert.equal(verifyLicenseKey('PHPRO-A7K9-2M4P-0000'), false);
assert.equal(verifyLicenseKey('INVALID'), false);

// 6. Test category classifier
assert.equal(classifyInvoice('', '星巴克企业管理有限公司', '*餐饮服务*拿铁'), '餐饮招待');
assert.equal(classifyInvoice('', '阿里云计算有限公司', '*信息技术服务*ECS'), '技术服务');

// 7. Test State Taxation Administration official e-invoice XML (数电票 XML) incl. Tax IDs
const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<EInvoice>
  <Header><EIid>26312000000889900112</EIid></Header>
  <EInvoiceData>
    <SellerInformation>
      <SellerName>杭州极光智能科技有限公司</SellerName>
      <SellerIdNum>91330100MA2K88990X</SellerIdNum>
    </SellerInformation>
    <BuyerInformation>
      <BuyerName>上海星辰科技有限公司</BuyerName>
      <BuyerIdNum>91310000MA1K39XX88</BuyerIdNum>
    </BuyerInformation>
    <BasicInformation>
      <IssueTime>2026-12-03 14:22:10</IssueTime>
      <TotalAmWithoutTax>1886.79</TotalAmWithoutTax>
      <TotalTaxAm>113.21</TotalTaxAm>
      <TotalTax-includedAmount>2000.00</TotalTax-includedAmount>
    </BasicInformation>
    <IssuItemInformation><ItemName>*信息技术服务*云主机与API加速包</ItemName></IssuItemInformation>
  </EInvoiceData>
  <GeneralOrSpecialVAT>电子发票（增值税专用发票）</GeneralOrSpecialVAT>
</EInvoice>`;
const rXml = parseTaxXmlText(sampleXml, 'cloud_invoice.xml');
assert.equal(rXml.invoiceNo, '26312000000889900112');
assert.equal(rXml.date, '2026-12-03');
assert.equal(rXml.buyer, '上海星辰科技有限公司');
assert.equal(rXml.buyerTaxId, '91310000MA1K39XX88');
assert.equal(rXml.seller, '杭州极光智能科技有限公司');
assert.equal(rXml.sellerTaxId, '91330100MA2K88990X');
assert.equal(rXml.totalAmount, 2000.00);
assert.equal(rXml.taxAmount, 113.21);
assert.equal(rXml.category, '技术服务');
assert.equal(rXml.confidence, 'verified');

// 7b. Test alternate Chinese Tax XML tag variants (GmfNsrsbh / XsfNsrsbh & BuyerTaxID / SellerTaxID)
const altXml1 = `<Invoice><Fphm>26312000000999888777</Fphm><Kprq>2026-12-04</Kprq><Gmfmc>测试买方</Gmfmc><GmfNsrsbh>91110105MA0012345A</GmfNsrsbh><Xsfmc>测试卖方</Xsfmc><XsfNsrsbh>91440300MA5D98765B</XsfNsrsbh><Jshj>388.00</Jshj></Invoice>`;
const rAlt1 = parseTaxXmlText(altXml1, 'alt1.xml');
assert.equal(rAlt1.buyerTaxId, '91110105MA0012345A');
assert.equal(rAlt1.sellerTaxId, '91440300MA5D98765B');

const altXml2 = `<Invoice><InvoiceNo>26312000000111222333</InvoiceNo><IssueDate>2026-12-05</IssueDate><PurchaserName>买方B</PurchaserName><PurchaserTaxId>91320100MA1ABCDE11</PurchaserTaxId><SellerName>卖方B</SellerName><SellerTaxID>91310115MA1XYZ9922</SellerTaxID><TotalAmount>99.50</TotalAmount></Invoice>`;
const rAlt2 = parseTaxXmlText(altXml2, 'alt2.xml');
assert.equal(rAlt2.buyerTaxId, '91320100MA1ABCDE11');
assert.equal(rAlt2.sellerTaxId, '91310115MA1XYZ9922');

// 8. Test real zipped .ofd archive parsing (OFD ZIP + original_invoice.xml + Tax IDs)
const ofdZip = new JSZip();
ofdZip.file('Doc_0/Attachs/original_invoice.xml', sampleXml);
const ofdBuf = await ofdZip.generateAsync({ type: 'arraybuffer' });
const rOfd = await parseOfdArrayBuffer(ofdBuf, 'tax_shudian.ofd');
assert.equal(rOfd.invoiceNo, '26312000000889900112');
assert.equal(rOfd.totalAmount, 2000.00);
assert.equal(rOfd.seller, '杭州极光智能科技有限公司');
assert.equal(rOfd.buyerTaxId, '91310000MA1K39XX88');
assert.equal(rOfd.sellerTaxId, '91330100MA2K88990X');

// 8b. Test OFD fallback <ofd:TextCode> tax ID extraction
const ofdTextZip = new JSZip();
ofdTextZip.file(
  'Doc_0/Pages/Page_0/Content.xml',
  `<ofd:Page><ofd:TextCode>电子发票（普通发票）</ofd:TextCode><ofd:TextCode>发票号码：26312000000123456789</ofd:TextCode><ofd:TextCode>开票日期：2026年12月05日</ofd:TextCode><ofd:TextCode>购买方信息 名称：甲公司 统一社会信用代码：91310000MA1K39XX88</ofd:TextCode><ofd:TextCode>销售方信息 名称：乙公司 统一社会信用代码：91330100MA2K88990X</ofd:TextCode><ofd:TextCode>（小写）¥520.00</ofd:TextCode></ofd:Page>`
);
const ofdTextBuf = await ofdTextZip.generateAsync({ type: 'arraybuffer' });
const rOfdText = await parseOfdArrayBuffer(ofdTextBuf, 'fallback.ofd');
assert.equal(rOfdText.buyerTaxId, '91310000MA1K39XX88');
assert.equal(rOfdText.sellerTaxId, '91330100MA2K88990X');
assert.equal(rOfdText.totalAmount, 520.00);

// 9. Test FREE_REAL_LIMIT === 3, private_keys.txt compatibility, & Urgent 7-day Honor Pass lifecycle
assert.equal(FREE_REAL_LIMIT, 3);
assert.equal(getFreeLimit(), 3);
assert.equal(verifyLicenseKey('PHPRO-WQ8G-RJKK-ML9D'), true);
assert.equal(verifyLicenseKey('PHPRO-MTEJ-PQSN-7KL8'), true);

const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
  clear: () => memStore.clear(),
};

assert.equal(getPlanMode(), 'free');
assert.equal(isUrgentPassActive(), false);
assert.equal(isProUnlocked(), false);

const until = activateUrgentPass(7);
assert.ok(until > Date.now() + 6 * 24 * 60 * 60 * 1000);
assert.equal(isUrgentPassActive(), true);
assert.equal(getPlanMode(), 'pro_urgent');
assert.equal(isProUnlocked(), true);

// Simulate expired urgent pass
localStorage.setItem('piaohui_urgent_pass_until', String(Date.now() - 5000));
assert.equal(isUrgentPassActive(), false);
assert.equal(getPlanMode(), 'free');
assert.equal(isProUnlocked(), false);

// Activate both urgent pass and permanent key -> permanent takes precedence
activateUrgentPass(7);
assert.equal(saveLicenseKey('PHPRO-WQ8G-RJKK-ML9D'), true);
assert.equal(getPlanMode(), 'pro_permanent');
assert.equal(isProUnlocked(), true);

// 10. Test deterministic safe filename generation & deduplication for ZIP rename
const used = new Set();
const f1 = buildRenamedInvoiceFilename(
  { date: '2026-12-03', seller: '滴滴/出行:科技*有限公司', totalAmount: 146, invoiceNo: '26312000000184920311', fileName: 'orig.pdf' },
  used
);
const f2 = buildRenamedInvoiceFilename(
  { date: '2026-12-03', seller: '滴滴/出行:科技*有限公司', totalAmount: 146, invoiceNo: '26312000000184920311', fileName: 'orig_copy.pdf' },
  used
);
const f3 = buildRenamedInvoiceFilename(
  { date: '2026-12-03', seller: '滴滴/出行:科技*有限公司', totalAmount: 146, invoiceNo: '26312000000184920311', fileName: 'orig_copy2.pdf' },
  used
);
assert.equal(f1, '2026-12-03_滴滴出行科技有限公司_146.00_84920311.pdf');
assert.equal(f2, '2026-12-03_滴滴出行科技有限公司_146.00_84920311_2.pdf');
assert.equal(f3, '2026-12-03_滴滴出行科技有限公司_146.00_84920311_3.pdf');
const fImg = buildRenamedInvoiceFilename(
  { date: '', seller: '星巴克收据', totalAmount: 38.5, invoiceNo: '', fileName: 'receipt.JPG' },
  used
);
assert.equal(fImg, '0000-00-00_星巴克收据_38.50_NOID.jpg');

console.log('ALL 10 PDF / OFD / XML PARSER, TAX-ID, LICENSE, URGENT-PASS & ZIP-RENAME TESTS PASSED ✓');
