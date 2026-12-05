// Realistic 8-invoice Chinese reimbursement sample dataset (including 1 deliberate duplicate!)
// Renders authentic miniature Chinese e-invoice preview PNGs on canvas for immediate interactive wow.

const RAW_DEMO_ITEMS = [
  {
    fileName: '数电普票_滴滴出行_20261128.pdf',
    invoiceType: '数电普通发票',
    invoiceNo: '26312000000184920311',
    date: '2026-11-28',
    buyer: '上海星辰科技有限公司',
    seller: '滴滴出行科技有限公司',
    itemName: '*运输服务*客运服务费',
    amountExTax: 141.75,
    taxAmount: 4.25,
    totalAmount: 146.00,
    category: '交通出行',
  },
  {
    fileName: '铁路电子客票_上海虹桥至北京南.pdf',
    invoiceType: '铁路电子客票',
    invoiceNo: '26119000000492018472',
    date: '2026-11-29',
    buyer: '上海星辰科技有限公司',
    seller: '中国国家铁路集团有限公司',
    itemName: '*铁路客票*G12 上海虹桥→北京南 二等座',
    amountExTax: 607.34,
    taxAmount: 54.66,
    totalAmount: 662.00,
    category: '交通出行',
  },
  {
    fileName: '数电专票_北京中关村亚朵酒店_住宿.pdf',
    invoiceType: '数电专用发票',
    invoiceNo: '26112000000837461920',
    date: '2026-12-01',
    buyer: '上海星辰科技有限公司',
    seller: '北京中关村亚朵酒店管理有限公司',
    itemName: '*住宿服务*商务大床房（2晚）',
    amountExTax: 1113.21,
    taxAmount: 66.79,
    totalAmount: 1180.00,
    category: '酒店住宿',
  },
  {
    fileName: '数电普票_客户端餐饮招待_20261130.pdf',
    invoiceType: '数电普通发票',
    invoiceNo: '26112000000674839201',
    date: '2026-11-30',
    buyer: '上海星辰科技有限公司',
    seller: '北京四季民福餐饮管理有限公司',
    itemName: '*餐饮服务*商务工作餐',
    amountExTax: 458.49,
    taxAmount: 27.51,
    totalAmount: 486.00,
    category: '餐饮招待',
  },
  {
    fileName: '数电普票_滴滴出行_重复提交测试.pdf',
    invoiceType: '数电普通发票',
    invoiceNo: '26312000000184920311', // Deliberate duplicate of Row 1!
    date: '2026-11-28',
    buyer: '上海星辰科技有限公司',
    seller: '滴滴出行科技有限公司',
    itemName: '*运输服务*客运服务费',
    amountExTax: 141.75,
    taxAmount: 4.25,
    totalAmount: 146.00,
    category: '交通出行',
  },
  {
    fileName: '数电专票_京东办公耗材采购.pdf',
    invoiceType: '数电专用发票',
    invoiceNo: '26312000000918273645',
    date: '2026-12-02',
    buyer: '上海星辰科技有限公司',
    seller: '上海京东才奥电子商务有限公司',
    itemName: '*办公用品*A4打印纸及签字笔套装',
    amountExTax: 300.00,
    taxAmount: 39.00,
    totalAmount: 339.00,
    category: '办公采购',
  },
  {
    fileName: '数电专票_阿里云服务器续费.pdf',
    invoiceType: '数电专用发票',
    invoiceNo: '26332000000554433221',
    date: '2026-12-03',
    buyer: '上海星辰科技有限公司',
    seller: '阿里云计算有限公司',
    itemName: '*信息技术服务*ECS云服务器月度资源包',
    amountExTax: 924.53,
    taxAmount: 55.47,
    totalAmount: 980.00,
    category: '技术服务',
  },
  {
    fileName: '数电普票_顺丰速运合同寄件.pdf',
    invoiceType: '数电普通发票',
    invoiceNo: '26442000000776655443',
    date: '2026-12-04',
    buyer: '上海星辰科技有限公司',
    seller: '深圳顺丰泰森控股（集团）有限公司',
    itemName: '*物流辅助服务*商务合同加急快递',
    amountExTax: 46.70,
    taxAmount: 2.80,
    totalAmount: 49.50,
    category: '办公采购',
  },
];

function renderMockInvoiceCanvas(item) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');

  // Crisp paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle classic red-brown Chinese e-invoice border & header accents
  const accent = item.invoiceType.includes('铁路') ? '#1E40AF' : '#9E3D2E';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 108, 904, 396);

  // Title
  ctx.fillStyle = accent;
  ctx.font = '600 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(item.invoiceType, 480, 56);

  // Double underline under title
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(310, 68);
  ctx.lineTo(650, 68);
  ctx.moveTo(310, 74);
  ctx.lineTo(650, 74);
  ctx.stroke();

  // Official-style oval stamp mark (purely decorative demo graphic)
  ctx.save();
  ctx.strokeStyle = 'rgba(158, 61, 46, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(480, 58, 56, 32, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(158, 61, 46, 0.45)';
  ctx.font = '500 11px sans-serif';
  ctx.fillText('样例电子发票', 480, 62);
  ctx.restore();

  // Right metadata: invoiceNo & date
  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = '15px "SF Mono", Menlo, monospace';
  ctx.fillText(`发票号码：${item.invoiceNo}`, 930, 50);
  ctx.fillText(`开票日期：${item.date}`, 930, 78);

  // Grid lines inside invoice table
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  ctx.beginPath();
  // Buyer/Seller row bottom
  ctx.moveTo(28, 198); ctx.lineTo(932, 198);
  // Center vertical divider for Buyer/Seller
  ctx.moveTo(480, 108); ctx.lineTo(480, 198);
  // Item table header bottom
  ctx.moveTo(28, 240); ctx.lineTo(932, 240);
  // Item table body bottom
  ctx.moveTo(28, 392); ctx.lineTo(932, 392);
  // Total row bottom
  ctx.moveTo(28, 444); ctx.lineTo(932, 444);
  ctx.stroke();

  // Buyer & Seller content
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '600 15px "PingFang SC", sans-serif';
  ctx.fillText('购买方信息', 44, 136);
  ctx.fillText('销售方信息', 496, 136);

  ctx.fillStyle = '#0F172A';
  ctx.font = '16px "PingFang SC", sans-serif';
  ctx.fillText(`名  称：${item.buyer}`, 44, 172);
  ctx.fillText(`名  称：${item.seller}`, 496, 172);

  // Column headers
  ctx.fillStyle = accent;
  ctx.font = '600 14px "PingFang SC", sans-serif';
  ctx.fillText('项目名称', 48, 224);
  ctx.fillText('费用分类', 440, 224);
  ctx.textAlign = 'right';
  ctx.fillText('不含税金额', 690, 224);
  ctx.fillText('税额', 805, 224);
  ctx.fillText('价税合计', 916, 224);

  // Item line
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '16px "PingFang SC", sans-serif';
  ctx.fillText(item.itemName, 48, 282);
  ctx.fillStyle = '#475569';
  ctx.fillText(item.category, 440, 282);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '16px "SF Mono", Menlo, monospace';
  ctx.fillText(`¥${item.amountExTax.toFixed(2)}`, 690, 282);
  ctx.fillText(`¥${item.taxAmount.toFixed(2)}`, 805, 282);
  ctx.font = '600 16px "SF Mono", Menlo, monospace';
  ctx.fillText(`¥${item.totalAmount.toFixed(2)}`, 916, 282);

  // Summary row
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '600 16px "PingFang SC", sans-serif';
  ctx.fillText('价税合计（小写）', 48, 424);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 22px "SF Mono", Menlo, monospace';
  ctx.fillText(`¥ ${item.totalAmount.toFixed(2)}`, 916, 425);

  // Remark row
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '14px "PingFang SC", sans-serif';
  ctx.fillText('备  注：票汇 Pro 演示样例发票 · 100% 本地生成', 48, 478);

  return canvas.toDataURL('image/png');
}

export function buildDemoInvoices() {
  return RAW_DEMO_ITEMS.map((item, idx) => ({
    id: `demo_${idx + 1}_${Date.now()}`,
    ...item,
    invoiceCode: '',
    confidence: 'verified',
    isDemo: true,
    pdfBytes: null,
    previewDataUrl: renderMockInvoiceCanvas(item),
    aspectRatio: 960 / 560,
  }));
}
