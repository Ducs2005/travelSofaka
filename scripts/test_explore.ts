import assert from 'node:assert/strict';
import test from 'node:test';
import { searchPlaces, categories, destinations, resolvePlace } from '../src/presentation/screens/explore/destinations';

test('Khám phá chỉ tìm theo tên và giữ liên kết Hạ Long cũ', () => {
  assert.equal(searchPlaces('  DA nang ')[0]?.name, 'Đà Nẵng');
  assert.equal(searchPlaces('sai gon')[0]?.name, 'TP. Hồ Chí Minh');
  assert.equal(resolvePlace({ title: 'Vịnh Hạ Long' })?.id, 'dest_3');
  assert.deepEqual(searchPlaces('miền trung'), []);
  assert.deepEqual(searchPlaces('biển'), []);
});

function ids(query: string) {
  return searchPlaces(query).map(item => item.id);
}

test('Mỗi điểm đến có ID riêng và thuộc một nhóm hợp lệ', () => {
  assert.equal(new Set(destinations.map(item => item.id)).size, destinations.length);
  for (const item of destinations) {
    assert.ok(categories.includes(item.category));
    assert.deepEqual(ids(item.title), [item.id]);
  }
});

test('Tìm tên không phân biệt Đ/đ, chữ hoa, dấu và khoảng trắng', () => {
  for (const query of ['Đà Nẵng', 'da nang', '  đÀ   NẴNG  ', 'Đà Nẵng'.normalize('NFD')]) {
    assert.deepEqual(ids(query), ['dest_1']);
  }
});

test('Xóa lọc sau khi không có kết quả và chọn Hội An', () => {
  assert.deepEqual(ids('xyz123'), []);
  assert.deepEqual(searchPlaces('   '), destinations);
  assert.equal(searchPlaces('hoi an')[0]?.title, 'Hoi An Ancient Town');
});

test('Thẻ địa điểm từ bảng tin dùng chung ID với Explore, giữ được địa điểm ngoài danh mục', () => {
  assert.equal(resolvePlace({ title: '📍 HỘI AN, Quảng Nam' })?.id, 'dest_2');
  assert.equal(resolvePlace({ title: 'Hoi An Ancient Town' })?.id, 'dest_2');
  assert.equal(resolvePlace({ title: '  ' }), undefined);
  const other = resolvePlace({ title: '📍 Mũi Né' })!;
  assert.equal(other.id, resolvePlace({ title: 'Mui  Ne' })?.id);
});

test('Danh mục từ quản trị ghi đè theo ID, ẩn và thêm điểm mà vẫn giữ bản gốc', async () => {
  const { applyCatalog, bundledDestinations } = await import('../src/presentation/screens/explore/destinations');
  const original = bundledDestinations[0];
  try {
    applyCatalog([
      { ...original, hidden: true },
      { ...bundledDestinations[1], dailyBudget: 123000, hidden: false },
      { ...original, id: 'new', name: 'Biển mới', title: 'New Beach', hidden: false },
    ]);
    assert.deepEqual(ids('Đà Nẵng'), []);
    assert.equal(searchPlaces('hoi an')[0].dailyBudget, 123000);
    assert.equal(resolvePlace({ title: 'bien moi' })?.id, 'new');
  } finally {
    applyCatalog([]);
  }
  assert.equal(ids('da nang')[0], original.id);
});
