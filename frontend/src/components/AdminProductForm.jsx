import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { isMock } from '../api';
import { categoryLabel } from '../utils/format.js';
import { prepareProductPhoto } from '../utils/productPhoto.js';
import ProductImage from './ProductImage.jsx';

const EMPTY = { name: '', sku: '', description: '', price: '', stock: '0', imageUrl: '', categoryId: '', isActive: true };

// Create (/admin/products/new) and edit (/admin/products/:id/edit) share this form.
export default function AdminProductForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedImage, setSavedImage] = useState('');
  const [imageJpeg, setImageJpeg] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState('');

  useEffect(() => {
    let alive = true;
    api.listCategories().then((c) => alive && setCategories(c)).catch(() => {});
    if (editing) {
      (api.adminGetProduct ?? api.getProduct)(id)
        .then((p) => {
          if (!alive) return;
          setSavedImage(p.imageUrl ?? '');
          setForm({
            name: p.name ?? '',
            sku: p.sku ?? '',
            description: p.description ?? '',
            price: String(p.price ?? ''),
            stock: String(p.stock ?? 0),
            imageUrl: p.imageUrl?.startsWith('/api/products/') ? undefined : (p.imageUrl ?? ''),
            isActive: p.isActive ?? true,
            categoryId: p.categoryId ?? p.category?.id ?? (typeof p.category === 'string' ? p.category : ''),
          });
        })
        .catch((e) => alive && setError(e.message))
        .finally(() => alive && setLoading(false));
    }
    return () => { alive = false; };
  }, [id, editing]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const chooseImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    setImageBusy(true);
    try {
      setImageJpeg(await prepareProductPhoto(file));
      setForm((current) => ({ ...current, imageUrl: '' }));
    } catch (err) {
      setImageError(err.message);
    } finally {
      setImageBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (imageBusy) return;
    setBusy(true);
    setError('');
    try {
      const payload = { ...form, imageJpeg };
      if (editing) await api.updateProduct(id, payload);
      else await api.createProduct(payload);
      navigate('/admin/products', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  if (loading) return <p className="state">Đang tải…</p>;

  return (
    <form className="panel admin-form" onSubmit={submit}>
      <p className="crumbs"><Link to="/admin/products">Quản lý sản phẩm</Link> › {editing ? 'Chỉnh sửa' : 'Thêm mới'}</p>
      <h1>{editing ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'}</h1>
      {error && <p className="state error">{error}</p>}

      <label className="field">Tên sản phẩm
        <input value={form.name} onChange={set('name')} required maxLength={180} />
      </label>

      <div className="field-row">
        <label className="field">Mã SKU
          <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
            required maxLength={80} pattern="[A-Z0-9][A-Z0-9._\-]*" title="Dùng chữ in hoa, chữ số, dấu chấm, gạch dưới hoặc gạch ngang" placeholder="MQTT-ESP32-001" />
        </label>
        <label className="field">Danh mục
          <select value={form.categoryId} onChange={set('categoryId')}>
            <option value="">Chưa phân loại</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{categoryLabel(c.name)}</option>)}
          </select>
        </label>
      </div>

      <div className="field-row">
        <label className="field">Giá bán
          <input type="number" min="0.01" step="0.01" value={form.price} onChange={set('price')} required />
        </label>
        {!api.adjustInventory && <label className="field">Tồn kho
          <input type="number" min="0" step="1" value={form.stock} onChange={set('stock')} required />
        </label>}
      </div>
      {!editing && api.adjustInventory && <p className="hint">Sau khi tạo, vào mục Kho hàng để nhập số lượng ban đầu.</p>}
      {editing && api.adjustInventory && (
        <label><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Đang kinh doanh</label>
      )}

      <fieldset className="product-photo">
        <legend>Ảnh linh kiện</legend>
        {imageJpeg
          ? <img className="pimg pimg-sm" src={`data:image/jpeg;base64,${imageJpeg}`} alt="Ảnh sẽ lưu" />
          : <ProductImage product={{ ...form, imageUrl: form.imageUrl ?? savedImage }} size="sm" />}
        {!isMock && <label className="field">Chọn ảnh từ máy
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} disabled={busy || imageBusy} />
          <small>JPG, PNG hoặc WebP, tối đa 8 MB.</small>
        </label>}
        {imageError && <p className="state error" role="alert">{imageError}</p>}
        {imageBusy && <p className="hint" role="status">Đang xử lý ảnh…</p>}
        <label className="field">Đường dẫn ảnh <small>(không bắt buộc)</small>
          <input type="url" value={form.imageUrl ?? ''} onChange={(e) => {
            setImageJpeg('');
            setImageError('');
            set('imageUrl')(e);
          }} placeholder="https://…" maxLength={2048} disabled={busy || imageBusy} />
        </label>
        {(imageJpeg || (form.imageUrl ?? savedImage)) && <button type="button" className="btn btn-light"
          disabled={busy || imageBusy} onClick={() => {
            setImageJpeg('');
            setImageError('');
            setForm((current) => ({ ...current, imageUrl: '' }));
          }}>Bỏ ảnh đã chọn</button>}
      </fieldset>

      <label className="field">Mô tả <small>(không bắt buộc)</small>
        <textarea rows={5} value={form.description} onChange={set('description')} maxLength={5000} />
      </label>

      <div className="form-actions">
        <button className="btn btn-yellow" disabled={busy || imageBusy}>{busy ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Tạo sản phẩm'}</button>
        <Link to="/admin/products" className="btn btn-light">Hủy</Link>
      </div>
    </form>
  );
}
