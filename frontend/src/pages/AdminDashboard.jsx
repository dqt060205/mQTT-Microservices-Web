import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api, { isMock } from '../api';
import { formatDate, formatPrice } from '../utils/format.js';
import { ORDER_LABELS } from '../utils/orders.js';

function Chart({ title, rows, format = String }) {
  const maximum = Math.max(1, ...rows.map((row) => Number(row.value)));
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="admin-chart">
        {rows.map(({ label, value }) => <div className="admin-chart-row" key={label}>
          <span>{label}</span><meter value={Number(value)} min="0" max={maximum} aria-label={label} />
          <span>{format(value)}</span>
        </div>)}
      </div>
    </section>
  );
}

const vietnamParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: 'numeric',
}).formatToParts();

export default function AdminDashboard() {
  const [year, setYear] = useState(Number(vietnamParts.find((part) => part.type === 'year').value));
  const [month, setMonth] = useState(Number(vietnamParts.find((part) => part.type === 'month').value));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isMock || year < 2000 || year > 2100) return undefined;
    let active = true;
    setData(null);
    setError('');
    Promise.all([api.orderReport(year, month), api.inventorySummary()])
      .then(([order, inventory]) => active && setData({ ...order, ...inventory }))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [year, month]);

  if (isMock) return <Navigate to="/admin/products" replace />;
  const metrics = data && [
    ['Tổng doanh thu', formatPrice(data.totalRevenue)], ['Doanh thu tháng chọn', formatPrice(data.revenue)],
    ['Doanh thu tháng trước', formatPrice(data.previousRevenue)], ['Tăng trưởng', data.growth == null ? '—' : `${data.growth}%`],
    ['Tổng số đơn', data.allOrders], ['Đơn hàng tháng chọn', data.totalOrders], ['Chờ duyệt', (data.statuses.PAID ?? 0) + (data.statuses.AWAITING_APPROVAL ?? 0)],
    ['Đã duyệt', (data.statuses.APPROVED ?? 0) + (data.statuses.PROCESSING ?? 0)],
    ['Đang giao', data.statuses.SHIPPED ?? 0], ['Hoàn thành', data.statuses.DELIVERED ?? 0],
    ['Từ chối hoặc hủy', (data.statuses.REJECTED ?? 0) + (data.statuses.CANCELLED ?? 0)],
    ['Đang kinh doanh', data.totalProducts], ['Sắp hết hàng', data.lowStock], ['Hết hàng', data.outOfStock],
  ];
  return (
    <>
      <h1>Tổng quan và doanh thu</h1>
      <div className="admin-filters">
        <label className="field">Tháng <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
        </select></label>
        <label className="field">Năm <input type="number" min="2000" max="2100" value={year || ''} onChange={(e) => setYear(Number(e.target.value))} /></label>
      </div>
      {error && <p className="state error" role="alert">{error}</p>}
      {!error && !data && <p className="state">{year >= 2000 && year <= 2100 ? 'Đang tải báo cáo…' : 'Nhập năm từ 2000 đến 2100.'}</p>}
      {data && <>
        <div className="admin-metrics">{metrics.map(([label, value]) => <div className="panel" key={label}>{label}<strong>{value}</strong></div>)}</div>
        {data.completedWithoutDate > 0 && <p className="hint">{data.completedWithoutDate} đơn cũ thiếu ngày hoàn thành. Doanh thu các đơn này chỉ được tính vào tổng.</p>}
        <div className="admin-report">
          <Chart title="Doanh thu theo tháng" rows={data.monthly.map((row) => ({ label: `T${row.month}`, value: row.revenue }))} format={formatPrice} />
          <Chart title="Số đơn theo tháng" rows={data.monthly.map((row) => ({ label: `T${row.month}`, value: row.orders }))} />
          <Chart title="Trạng thái đơn trong tháng" rows={Object.entries(ORDER_LABELS).map(([key, label]) => ({ label, value: data.statuses[key] ?? 0 }))} />
          {data.top.length ? <Chart title="Sản phẩm bán chạy" rows={data.top.map((row) => ({ label: row.name, value: row.quantity }))} />
            : <section className="panel"><h2>Sản phẩm bán chạy</h2><p>Chưa có dữ liệu trong tháng.</p></section>}
        </div>
        <section className="panel admin-detail">
          <h2>Đơn hàng gần đây</h2>
          {data.recent.length ? <ul>{data.recent.map((row) => <li key={row.id}>
            <Link to={`/admin/orders/${row.id}`}>#{row.id.slice(0, 8)}</Link> · {ORDER_LABELS[row.status]} · {formatPrice(row.totalAmount)} · {formatDate(row.createdAt)}
          </li>)}</ul> : <p>Chưa có đơn hàng trong tháng.</p>}
        </section>
      </>}
    </>
  );
}
