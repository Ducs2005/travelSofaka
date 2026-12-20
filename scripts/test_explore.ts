import assert from 'node:assert/strict';
import test from 'node:test';
import { categories, destinations, filterDestinations, type Category } from '../src/presentation/screens/explore/destinations';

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
