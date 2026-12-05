import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { parseInvoiceText, annotateDuplicates, classifyInvoice } from '../src/parser.js';
import { parseTaxXmlText, parseOfdArrayBuffer } from '../src/ofdXmlParser.js';
import { computeChecksum, verifyLicenseKey } from '../src/license.js';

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

// 7. Test State Taxation Administration official e-invoice XML (数电票 XML)
const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<EInvoice>
  <Header><EIid>26312000000889900112</EIid></Header>
  <EInvoiceData>
    <SellerInformation><SellerName>杭州极光智能科技有限公司</SellerName></SellerInformation>
    <BuyerInformation><BuyerName>上海星辰科技有限公司</BuyerName></BuyerInformation>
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
assert.equal(rXml.seller, '杭州极光智能科技有限公司');
assert.equal(rXml.totalAmount, 2000.00);
assert.equal(rXml.taxAmount, 113.21);
assert.equal(rXml.category, '技术服务');
assert.equal(rXml.confidence, 'verified');

// 8. Test real zipped .ofd archive parsing (OFD ZIP + original_invoice.xml)
const ofdZip = new JSZip();
ofdZip.file('Doc_0/Attachs/original_invoice.xml', sampleXml);
const ofdBuf = await ofdZip.generateAsync({ type: 'arraybuffer' });
const rOfd = await parseOfdArrayBuffer(ofdBuf, 'tax_shudian.ofd');
assert.equal(rOfd.invoiceNo, '26312000000889900112');
assert.equal(rOfd.totalAmount, 2000.00);
assert.equal(rOfd.seller, '杭州极光智能科技有限公司');

console.log('ALL 8 PDF / OFD / XML PARSER & LICENSE TESTS PASSED ✓');
