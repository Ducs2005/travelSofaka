import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { maxImageBytes } from '../shared';
import { mergeCatalog } from '../../src/presentation/screens/explore/destinations';
import { command, commandSchema } from './actions';
import { cloudinaryUpload, prepareImage } from './images';

const sample = () => sharp({ create: { width: 2500, height: 1250, channels: 3, background: '#206165' } });
test('Converts JPEG, PNG and WebP to a bounded JPEG without EXIF', async () => {
  for (const fmt of ['jpeg', 'png', 'webp'] as const) {
    const raw = await sample().withMetadata({ orientation: 6 }).toFormat(fmt).toBuffer();
    const output = await prepareImage(raw, 'image/' + fmt);
    const { width, height, format, exif } = await sharp(output).metadata();
    assert.equal(format, 'jpeg');
    assert.equal(Math.max(width!, height!), 1920);
    assert.equal(exif, undefined);
  }
});

test('Blocks empty, oversized, corrupt and mismatched files', async () => {
  await assert.rejects(prepareImage(Buffer.alloc(0), 'image/jpeg'), { status: 415 });
  await assert.rejects(prepareImage(Buffer.alloc(maxImageBytes + 1), 'image/png'), { status: 413 });
  await assert.rejects(prepareImage(Buffer.from('broken'), 'image/jpeg'), { status: 422 });
  await assert.rejects(prepareImage(await sample().png().toBuffer(), 'image/webp'), { status: 422 });
  await assert.rejects(prepareImage(Buffer.from('<svg/>'), 'image/svg+xml'), { status: 415 });
});

const env = {
  EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET: 'app-preset',
};
test('Cloudinary receives the image and preset, and only the HTTPS URL reaches the catalog', async () => {
  const jpeg = await sample().jpeg().toBuffer();
  for (const preset of ['app-preset', 'destination-preset']) {
    const config = preset === 'app-preset' ? env : { ...env, CLOUDINARY_DESTINATION_UPLOAD_PRESET: preset };
    const secure_url = 'https://res.cloudinary.com/demo-cloud/image/upload/cover.jpg';
    let request: Request | undefined;
    const url = await cloudinaryUpload(jpeg, config, async (url, opts) => {
      request = new Request(url, opts);
      return Response.json({ secure_url });
    });
    assert.equal(url, secure_url);
    assert.equal(request?.url, 'https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    assert.equal(request?.method, 'POST');
    const body = await request!.formData();
    assert.equal(body.get('upload_preset'), preset);
    const file = body.get('file') as File;
    assert.equal(file.type, 'image/jpeg');
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), jpeg);
    const place = { ...mergeCatalog([])[0], image: url };
    assert.ok(command.safeParse({ kind: 'destinations', place }).success);
    place.image = '/api/images/' + crypto.randomUUID() + '.jpg';
    assert.ok(commandSchema(true).safeParse({ kind: 'destinations', place }).success);
    assert.ok(!command.safeParse({ kind: 'destinations', place }).success);
  }
});
test('Rejects missing config, insecure URLs and Cloudinary errors', async () => {
  const image = await sample().jpeg().toBuffer();
  await assert.rejects(cloudinaryUpload(image, {}), { status: 503 });
  for (const res of [
    Response.json({ secure_url: 'http://example.org/photo' }),
    Response.json({}),
    new Response(null, { status: 400 }),
  ]) {
    await assert.rejects(
      cloudinaryUpload(image, env, async () => res),
      { status: 502 },
    );
  }
  await assert.rejects(
    cloudinaryUpload(image, env, async () => {
      throw Error('offline');
    }),
    { status: 502 },
  );
});
