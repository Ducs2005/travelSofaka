import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { displayDate, displayError, displayTime, formatVndInput, parseVndInput } from '../src/core/utils/display';
import { destinationLabel } from '../src/presentation/screens/explore/destinations';

const read = (file: string) => readFileSync('src/presentation/' + file, 'utf8');
const files = readdirSync('src/presentation', { recursive: true, encoding: 'utf8' })
  .map(name => name.replaceAll('\\', '/')).filter(name => name.endsWith('.tsx'));

test('Ngày cũ, ngày ISO và ngày địa phương có cùng định dạng', () => {
  for (const day of ['Sep 3, 2026', '2026-09-03', '3/9/2026', new Date(2026, 8, 3)]) {
    assert.equal(displayDate(day), '03/09/2026');
  }
  assert.equal(displayDate('31/02/2026'), '31/02/2026');
  assert.equal(displayDate(''), '');
});

test('Định dạng số tiền tự động thêm dấu chấm mỗi 3 chữ số', () => {
  assert.equal(formatVndInput('1000'), '1.000');
  assert.equal(formatVndInput('1000000'), '1.000.000');
  assert.equal(formatVndInput('185000'), '185.000');
  assert.equal(formatVndInput('00150000'), '150.000');
  assert.equal(formatVndInput(''), '');
  assert.equal(parseVndInput('3.500.000'), 3500000);
});

test('Giờ 24 tiếng giữ đúng nửa đêm và buổi trưa', () => {
  assert.equal(displayTime('12:05 AM'), '00:05');
  assert.equal(displayTime('12:05 PM'), '12:05');
  assert.equal(displayTime('7:20 pm'), '19:20');
  assert.equal(displayTime('21:30'), '21:30');
});

test('Tên cũ trong danh mục và địa điểm tự nhập', () => {
  assert.equal(destinationLabel('📍 Hoi An Ancient Town'), 'Hội An');
  assert.equal(destinationLabel('📍 Quán của Mai'), 'Quán của Mai');
});

test('Thông báo đăng nhập không hiển thị lỗi kỹ thuật', () => {
  assert.equal(displayError({ code: 'auth/invalid-credential' }, ''), 'Email hoặc mật khẩu không đúng.');
  assert.equal(displayError(new Error('request failed'), 'Thử lại'), 'Thử lại');
});

test('Mỗi tuyến có một màn hình, không còn bản trùng', () => {
  const routes = [...read('navigation/types.ts').matchAll(/\|\s*'([A-Z_]+)'/g)].map(m => m[1]);
  const cases = [...read('navigation/RootNavigator.tsx').matchAll(/case '([A-Z_]+)'/g)].map(m => m[1]);
  assert.deepEqual(cases.sort(), routes.sort());
  const screens = files.filter(f => f.startsWith('screens/') && f.endsWith('Screen.tsx'));
  assert.equal(screens.length, routes.length);
  for (const file of screens) assert.ok(read('screens/index.ts').includes(file.slice(8, -4)), file);
});

test('Bốn tab tiếng Việt dùng chung thanh điều hướng', () => {
  const bar = read('components/common/BottomNavBar.tsx');
  assert.deepEqual([...bar.matchAll(/label: '([^']+)'/g)].map(m => m[1]), ['Trang chủ', 'Khám phá', 'Chuyến đi', 'Hồ sơ']);
  assert.deepEqual(files.filter(f => /<BottomNavBar\s/.test(read(f))), ['navigation/BottomTabBar.tsx']);
});

test('Không tái sử dụng các nhãn tiếng Anh cũ trong JSX', () => {
  for (const file of files) {
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (ts.isJsxText(node) || ts.isStringLiteral(node)) {
        assert.doesNotMatch(node.text.trim(), /^(Home|Explore|Trips|Profile|Save|Edit|Cancel|Publish|Comments|Likes|Caption|Destination Tag)$|Create Post|Daily Schedule|Add Activity|View Place|TripMate|AI RECEIPT OCR|ACTIVE TRIP\b/, file);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
});
