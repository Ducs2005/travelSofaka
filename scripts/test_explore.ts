import assert from 'node:assert/strict';
import test from 'node:test';
import { categories, destinations, filterDestinations, type Category, exploreResults, resolvePlace } from '../src/presentation/screens/explore/destinations';

function ids(query: string, category: Category = 'All') {
  return filterDestinations(query, category).map(item => item.id);
}

test('Mỗi điểm đến có ID riêng và thuộc một nhóm có thể chọn', () => {
  assert.equal(new Set(destinations.map(item => item.id)).size, destinations.length);
  for (const item of destinations) {
    assert.ok(categories.includes(item.category));
    assert.deepEqual(ids(item.title, item.category), [item.id]);
  }
});

test('Tìm tên không phân biệt Đ/đ, chữ hoa, dấu và khoảng trắng', () => {
  for (const query of ['Đà Nẵng', 'da nang', '  đÀ   NẴNG  ', 'Đà Nẵng'.normalize('NFD')]) {
    assert.deepEqual(ids(query), ['dest_1']);
  }
});

test('Kết hợp vùng tiếng Việt hoặc tiếng Anh với nhóm', () => {
  assert.deepEqual(ids('miền trung'), ['dest_1', 'dest_2']);
  assert.deepEqual(ids('Central Vietnam', 'Beaches'), ['dest_1']);
  assert.deepEqual(ids('tay nguyen', 'Mountains'), ['dest_4']);
  assert.deepEqual(ids('Quảng Nam', 'Heritage'), ['dest_2']);
  assert.deepEqual(ids('Hội An', 'Mountains'), []);
});

test('Xóa lọc sau khi không có kết quả và chọn Hội An', () => {
  assert.deepEqual(ids('xyz123'), []);
  assert.deepEqual(filterDestinations('   ', 'All'), destinations);
  assert.equal(filterDestinations('hoi an', 'All')[0]?.title, 'Hoi An Ancient Town');
});

test('Lọc theo vùng, loại hình, danh sách đã lưu và giá không làm đổi danh mục', () => {
  const original = destinations.map(d => d.id);
  const filters = { query: 'mien nam', category: 'All' as const, savedOnly: true, cheapest: true };
  assert.deepEqual(exploreResults(filters, []).map(d => d.id), []);
  assert.deepEqual(exploreResults(filters, [...destinations]).map(d => d.id), ['dest_8', 'dest_6']);
  assert.deepEqual(exploreResults({ ...filters, category: 'Rivers' }, [...destinations]).map(d => d.id), ['dest_8']);
  assert.deepEqual(ids('trang an'), ['dest_7']);
  assert.deepEqual(ids('sa pa'), ['dest_5']);
  assert.deepEqual(destinations.map(d => d.id), original);
});

test('Thẻ địa điểm từ bảng tin dùng chung ID với Explore, giữ được địa điểm ngoài danh mục', () => {
  assert.equal(resolvePlace({ title: '📍 HỘI AN, Quảng Nam' })?.id, 'dest_2');
  assert.equal(resolvePlace({ title: 'Hoi An Ancient Town' })?.id, 'dest_2');
  assert.equal(resolvePlace({ title: '  ' }), undefined);
  const other = resolvePlace({ title: '📍 Mũi Né' })!;
  assert.equal(other.id, resolvePlace({ title: 'Mui  Ne' })?.id);
  assert.deepEqual(exploreResults({ query: 'mui ne', category: 'All', savedOnly: true, cheapest: false }, [other]), [other]);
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
    assert.equal(filterDestinations('hoi an', 'All')[0].dailyBudget, 123000);
    assert.equal(resolvePlace({ title: 'bien moi' })?.id, 'new');
  } finally {
    applyCatalog([]);
  }
  assert.equal(ids('da nang')[0], original.id);
});
