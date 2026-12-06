'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'test-access-secret-with-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const db = require('../models');
const { loginSession } = require('./helpers/session');
const storage = require('../storage/files');
const app = require('../app');

test('Private files: formats, ownership, download, rollback and 50 MiB limit', async () => {
  assert.match(process.env.DATABASE_URL || '', /test|stage01/);

  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lumio-files-test-'));

  process.env.UPLOAD_DIR = directory;

  const server = app.listen(0, '127.0.0.1');

  await new Promise((resolve) => server.once('listening', resolve));

  const base = `http://127.0.0.1:${server.address().port}`;
  const users = [];
  const materialIds = [];
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');

  async function account(role, name) {
    const user = await db.User.create({
      email: `file-${name}-${Date.now()}@example.com`,
      role,
      name,
    });

    users.push(user);

    return { user, token: (await loginSession(user.id)).accessToken };
  }

  async function upload(token, filename, bytes, fields = {}, status = 201) {
    const form = new FormData();
    // Put the file before metadata to verify that field order is irrelevant.
    form.set('file', new Blob([bytes], { type: 'text/html' }), filename);

    for (const [key, value] of Object.entries(fields))
      form.set(key, typeof value === 'string' ? value : JSON.stringify(value));

    const response = await fetch(base + '/api/materials/upload', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const result = await response.json();

    assert.equal(response.status, status, JSON.stringify(result));

    if (response.status === 201) materialIds.push(result.id);

    return result;
  }

  async function call(url, method, token, body, status = 200) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: ['GET', 'HEAD'].includes(method) ? undefined : JSON.stringify(body || {}),
    });

    assert.equal(response.status, status);

    return response;
  }

  try {
    const t = await account('tutor', 'teacher');
    const a = await account('student', 'a');
    const b = await account('student', 'b');
    const p = await account('parent', 'parent');
    const other = await account('tutor', 'other');
    const tutor = await db.Tutor.create({
      userId: t.user.id,
      name: 'Files Tutor',
    });
    const another = await db.Tutor.create({
      userId: other.user.id,
      name: 'Other Tutor',
    });
    const sa = await db.Student.create({ userId: a.user.id, name: 'A' });
    const sb = await db.Student.create({ userId: b.user.id, name: 'B' });

    await sa.setParents([p.user.id]);

    const lesson = await db.Lesson.create({
      tutorId: tutor.id,
      subjectId: 1,
      topic: 'Files group',
      scheduledAt: new Date(),
    });

    await lesson.setStudents([sa.id, sb.id]);

    const foreign = await db.Lesson.create({
      tutorId: another.id,
      topic: 'Foreign',
      scheduledAt: new Date(),
    });

    await foreign.setStudents([sb.id]);
    await upload(undefined, 'test.pdf', pdf, {}, 401);
    await upload(a.token, 'test.pdf', pdf, {}, 403);

    const material = await upload(t.token, 'конспект.pdf', pdf, {
      title: 'Конспект',
      lessonIds: [lesson.id],
      subjectId: 1,
    });

    assert.equal(material.fileName, 'конспект.pdf');
    assert.equal(material.mimeType, 'application/pdf');
    assert.equal(material.fileSize, pdf.length);
    assert.equal(material.type, 'file');
    assert(!('storageKey' in material));
    assert.equal(material.fileUrl, `/api/materials/${material.id}/download`);

    const persisted = await db.Material.scope('withStorage').findByPk(material.id);

    assert(persisted.storageKey);

    const key = persisted.storageKey;

    for (const token of [t.token, a.token, b.token, p.token]) {
      const response = await call(material.fileUrl, 'GET', token);

      assert.match(response.headers.get('content-disposition'), /^attachment;/);
      assert.match(response.headers.get('cache-control'), /no-store/);
      assert.equal(response.headers.get('content-type'), 'application/pdf');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf);
    }

    const head = await call(material.fileUrl, 'HEAD', p.token);

    assert.equal(Number(head.headers.get('content-length')), pdf.length);
    await call(material.fileUrl, 'GET', undefined, undefined, 401);
    await call(material.fileUrl, 'GET', other.token, undefined, 403);
    await call(`/uploads/${key}`, 'GET', undefined, undefined, 404);
    await call(
      `/api/materials/${material.id}`,
      'PUT',
      t.token,
      { fileUrl: 'https://evil.example/replaced' },
      400
    );
    await call(
      `/api/materials/${material.id}`,
      'PUT',
      t.token,
      { storageKey: '../../etc/passwd' },
      400
    );
    await call(`/api/materials/${material.id}`, 'PUT', t.token, { lessonIds: [foreign.id] }, 403);

    for (const ext of ['zip', 'docx', 'pptx']) {
      const bytes = await fs.readFile(path.join(__dirname, `fixtures/materials/example.${ext}`));
      const uploaded = await upload(t.token, `example.${ext}`, bytes, {
        lessonIds: [lesson.id],
      });

      assert.equal(uploaded.fileSize, bytes.length);
    }

    const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const orphan = require('node:crypto').randomUUID() + '.pdf';
    const recent = require('node:crypto').randomUUID() + '.zip';
    const staleTemp = require('node:crypto').randomUUID() + '.tmp';

    await fs.writeFile(storage.keyPath(orphan), pdf);
    await fs.utimes(storage.keyPath(orphan), old, old);
    await fs.writeFile(storage.keyPath(recent), pdf);
    await fs.writeFile(path.join(storage.staging(), staleTemp), pdf);
    await fs.utimes(path.join(storage.staging(), staleTemp), old, old);
    await fs.utimes(storage.keyPath(key), old, old);
    assert.equal(await require('../scripts/prune-storage').prune(), 2);
    await fs.stat(storage.keyPath(key));
    await fs.stat(storage.keyPath(recent));
    await assert.rejects(
      require('../migrations/20261121000011-material-storage').down(
        db.sequelize.getQueryInterface()
      ),
      /Managed files exist/
    );

    const existing = await fs.readdir(directory);

    for (const [name, bytes, fields, status] of [
      ['fake.exe', pdf, {}, 400],
      ['fake.pdf', Buffer.from('<html>bad</html>'), {}, 400],
      ['fake.docx', pdf, {}, 400],
      [
        'fake.docx',
        await fs.readFile(path.join(__dirname, 'fixtures/materials/example.zip')),
        {},
        400,
      ],
      ['valid.pdf', pdf, { lessonIds: [999999] }, 400],
      ['valid.pdf', pdf, { lessonIds: [foreign.id] }, 403],
      ['valid.pdf', pdf, { tutorId: another.id }, 403],
      ['valid.pdf', pdf, { fileUrl: '/etc/passwd' }, 400],
    ])
      await upload(t.token, name, bytes, fields, status);

    assert.deepEqual((await fs.readdir(directory)).sort(), existing.sort());
    assert.deepEqual(await fs.readdir(storage.staging()), []);
    await call(
      '/api/materials',
      'POST',
      t.token,
      {
        tutorId: tutor.id,
        title: 'Path injection',
        type: 'file',
        fileUrl: '/etc/passwd',
      },
      400
    );
    await call(
      '/api/materials',
      'POST',
      t.token,
      {
        tutorId: tutor.id,
        title: 'Script',
        type: 'link',
        fileUrl: 'javascript:alert(1)',
      },
      400
    );

    const linked = await (
      await call(
        '/api/materials',
        'POST',
        t.token,
        {
          tutorId: tutor.id,
          title: 'Link',
          type: 'link',
          fileUrl: 'https://example.com/notes',
          lessonIds: [lesson.id],
        },
        201
      )
    ).json();

    materialIds.push(linked.id);
    await call(`/api/materials/${linked.id}/download`, 'GET', a.token, undefined, 404);
    // Enforce the actual multipart boundary, rather than mocking the parser.
    const limit = require('../middleware/upload').MAX_UPLOAD_BYTES;
    const max = Buffer.alloc(limit, 0);

    pdf.copy(max);

    const large = await upload(t.token, 'large.pdf', max);

    assert.equal(large.fileSize, limit);
    await upload(t.token, 'too-large.pdf', Buffer.concat([max, Buffer.from('x')]), {}, 413);
    assert.deepEqual(await fs.readdir(storage.staging()), []);
    await lesson.removeStudent(sb.id);
    await call(material.fileUrl, 'GET', b.token, undefined, 403);
    await call(`/api/materials/${material.id}`, 'DELETE', other.token, {}, 403);
    await call(`/api/materials/${material.id}`, 'DELETE', t.token, {}, 204);
    await assert.rejects(fs.stat(storage.keyPath(key)), { code: 'ENOENT' });
    await call(material.fileUrl, 'GET', a.token, undefined, 404);
    // A storage-level symlink cannot turn the download API into arbitrary file reads.
    const symlinkMaterial = materialIds.find(
      (id) => id !== material.id && id !== linked.id && id !== large.id
    );
    const target = await db.Material.scope('withStorage').findByPk(symlinkMaterial);

    await fs.unlink(storage.keyPath(target.storageKey));
    await fs.symlink('/etc/passwd', storage.keyPath(target.storageKey));
    await call(`/api/materials/${target.id}/download`, 'GET', t.token, undefined, 404);
  } finally {
    await db.Material.destroy({ where: { id: materialIds } });
    await db.User.destroy({ where: { id: users.map((u) => u.id) } });
    await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
    await fs.rm(directory, { recursive: true, force: true });
    delete process.env.UPLOAD_DIR;
  }
});
