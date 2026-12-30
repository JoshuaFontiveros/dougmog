// Checks for the public page and the app icon. Run them with: node --test
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PAGE = 'docs/index.html';
const PICTURE = 'docs/pets.jpg';
const ICON = 'app-icon.png';

function read(path) {
  assert.ok(existsSync(join(root, path)), `${path} does not exist`);
  return readFileSync(join(root, path));
}

const html = () => read(PAGE).toString('utf8');

const text = (markup) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const tags = (markup, name) => markup.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? [];

const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i'))?.[1];

function section(id) {
  const found = html().match(new RegExp(`<section[^>]*\\sid="${id}"[^>]*>([\\s\\S]*?)</section>`));
  assert.ok(found, `there is no section with the address #${id}`);
  return found[1];
}

// The part of a section below one of its <h3> headings, up to the next heading.
function part(markup, heading) {
  const pieces = markup.split(/<h3[^>]*>/).slice(1);
  const found = pieces.find((piece) => text(piece.split('</h3>')[0]) === heading);
  assert.ok(found, `the part "${heading}" is missing`);
  return text(found.split('</h3>')[1]);
}

const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'latin1', maxBuffer: 1024 ** 3 });

test('the three addresses for the app settings each lead to one section', () => {
  for (const id of ['privacy', 'data-deletion', 'terms']) {
    assert.equal(html().split(`id="${id}"`).length - 1, 1, `#${id} must be there exactly once`);
    assert.match(section(id), /<h2/, `#${id} must start with a heading`);
  }
});

// Section 4 of the Meta Platform Terms asks for each of these answers.
test('the policy answers what, why, who else, how long and how to delete', () => {
  const policy = section('privacy');
  assert.match(part(policy, 'What the tool reads'), /name of the person.*number Facebook, YouTube or Instagram uses/);
  assert.match(part(policy, 'What we use it for'), /answer comments/);
  assert.match(part(policy, 'Who else gets it'), /Anthropic receives the comments and names/);
  assert.match(part(policy, 'How long we keep it'), /30 days/);
  assert.match(part(policy, 'Your rights'), /delete it/);

  const steps = section('data-deletion').match(/<ol[\s\S]*?<\/ol>/)?.[0] ?? '';
  assert.match(text(steps), /send a private message/);
  assert.match(text(steps), /within 30 days/);
  assert.match(steps, /href="https:\/\/www\.facebook\.com\/douglasmoggie"/);
});

test('the policy names Claude and the company behind it', () => {
  assert.match(text(section('privacy')), /Claude, an AI assistant made by Anthropic/);
});

// Section III.A and III.E.4 of the YouTube API Services Developer Policies ask for each of these, with exactly these addresses:
// https://developers.google.com/youtube/terms/developer-policies, read on 2026-12-30.
test('the policy says what YouTube asks for', () => {
  const policy = section('privacy');
  assert.match(part(policy, 'YouTube'), /uses YouTube API Services/);
  assert.match(part(policy, 'YouTube'), /take that access back/);
  for (const address of ['http://www.google.com/policies/privacy', 'https://security.google.com/settings/security/permissions']) {
    assert.ok(policy.includes(`href="${address}"`), `the policy has no link to ${address}`);
  }
  assert.match(part(policy, 'Who else gets it'), /YouTube, where Google's privacy policy applies/);

  const kept = part(policy, 'How long we keep it');
  assert.match(kept, /numbers of our own videos.*as long as we need them/);
  assert.match(kept, /No comment and no name of a person who wrote one is in these files/);
  assert.match(kept, /take the tool's access to a channel back.*within 30 days/);

  const rights = policy.slice(policy.indexOf('Your rights'));
  assert.match(text(rights), /questions or complaints.*private message/);
  assert.match(rights, /href="https:\/\/www\.facebook\.com\/douglasmoggie"/);

  const deletion = text(section('data-deletion'));
  assert.match(deletion, /from YouTube.*within 7 days/);
  assert.match(deletion, /does not delete anything on YouTube/);

  const terms = section('terms');
  assert.ok(terms.includes('href="https://www.youtube.com/t/terms"'), 'the terms have no link to those of YouTube');
  assert.match(text(terms), /agree to be bound by YouTube's Terms of Service/);
});

test('the page is about all three platforms, and belongs to none of them', () => {
  const intro = text(html().match(/<main[^>]*>([\s\S]*?)<section/)?.[1] ?? '');
  assert.match(intro, /on Facebook, YouTube and Instagram/);
  assert.match(intro, /not part of Meta, Facebook, Instagram, Google or YouTube/);
  assert.match(text(section('data-deletion')), /Delete your comment where you wrote it: on Facebook, YouTube or Instagram/);
});

test('the date of the last change says the same to people and to programs', () => {
  const [, given, shown] = html().match(/<time datetime="(\d{4}-\d{2}-\d{2})">([^<]+)<\/time>/) ?? [];
  assert.ok(given, 'the page has no date');
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const [year, month, day] = given.split('-').map(Number);
  assert.equal(shown, `${day} ${months[month - 1]} ${year}`);
  assert.ok(given >= '2026-12-30', 'the page changed on 2026-12-30, and the date is older');
});

test('the links lead to the eight approved addresses and nowhere else', () => {
  const links = tags(html(), 'a').map((tag) => attribute(tag, 'href'));
  assert.deepEqual([...new Set(links)].sort(), [
    'http://www.google.com/policies/privacy',
    'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement',
    'https://security.google.com/settings/security/permissions',
    'https://www.anthropic.com/legal/privacy',
    'https://www.facebook.com/douglasmoggie',
    'https://www.facebook.com/privacy/policy/',
    'https://www.facebook.com/terms',
    'https://www.youtube.com/t/terms',
  ]);
});

// Meta's crawler has to be able to read the policy, and so does everybody else.
test("nothing keeps readers or Meta's crawler away from the text", () => {
  const page = html();
  assert.doesNotMatch(page, /<meta\b[^>]*(?:robots|noindex)/i, 'crawlers are sent away');
  assert.doesNotMatch(page, /<[^>]*\shidden\b/i, 'a part of the page is hidden');
  assert.doesNotMatch(page, /<!--/, 'a comment can swallow a part of the page');
});

test('the page loads nothing from outside and has no script, form or cookie', () => {
  const page = html();
  for (const name of ['script', 'form', 'input', 'iframe', 'object', 'embed', 'video', 'audio', 'base']) {
    assert.deepEqual(tags(page, name), [], `<${name}> does not belong on this page`);
  }
  assert.doesNotMatch(page, /\son[a-z]+\s*=|javascript:|http-equiv|@import|srcset/i);

  // Whatever the tag or the style rule: only a link may name another website.
  assert.doesNotMatch(page.replace(/<a\b[^>]*>/gi, ''), /\/\//);

  const loaded = [
    ...tags(page, 'link').map((tag) => attribute(tag, 'href')),
    ...tags(page, 'img').map((tag) => attribute(tag, 'src')),
    ...[...page.matchAll(/url\(\s*['"]?([^'")]*)/gi)].map((match) => match[1]),
  ];
  for (const address of loaded) {
    assert.match(address ?? '', /^[\w-]+\.\w+$/, `${address} is not a file next to the page`);
    read(`docs/${address}`);
  }
});

test('no file, commit or tag contains an email address', () => {
  const pattern = '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}';
  const addresses = (content) => content.match(new RegExp(pattern, 'g')) ?? [];

  const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard')
    .split('\0')
    .filter((path) => path && existsSync(join(root, path)));
  for (const published of [PAGE, PICTURE, ICON]) {
    assert.ok(files.includes(published), `${published} is not among the searched files`);
  }
  assert.deepEqual(addresses(files.join('\n')), [], 'the name of a file contains an address');
  for (const path of files) {
    assert.deepEqual(addresses(read(path).toString('latin1')), [], `${path} contains an address`);
  }

  // Everything that was ever committed, also what a later commit removed.
  const objects = git('rev-list', '--all', '--objects').split('\n').filter(Boolean);
  assert.deepEqual(addresses(objects.join('\n')), [], 'the history has one in the name of a file');
  for (const line of objects) {
    const id = line.split(' ')[0];
    const type = git('cat-file', '-t', id).trim();
    if (type === 'blob') {
      assert.deepEqual(addresses(git('cat-file', 'blob', id)), [], `the history has one in ${line}`);
    }
  }

  // Commits and tags need a sender. GitHub's own private addresses are fine there.
  const senders = git('log', '--all', '--format=%ae%n%ce%n%B') +
    git('for-each-ref', 'refs/tags', '--format=%(taggeremail)%(contents)');
  const isPrivate = (address) =>
    address.endsWith('@users.noreply.github.com') || address === ['noreply', 'github.com'].join('@');
  assert.deepEqual(addresses(senders).filter((address) => !isPrivate(address)), []);
});

test('the page does not write the name of its owner', () => {
  assert.doesNotMatch(html(), /joshua|fontiveros/i);
});

test('the icon is a PNG of 1024 by 1024 pixels', () => {
  const icon = read(ICON);
  assert.equal(icon.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20)], [1024, 1024]);
});

test('the pictures carry no text, camera or program data', () => {
  const icon = read(ICON);
  const chunks = new Set();
  for (let at = 8; at < icon.length; at += icon.readUInt32BE(at) + 12) {
    chunks.add(icon.toString('latin1', at + 4, at + 8));
  }
  const plain = ['IHDR', 'PLTE', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'cHRM', 'pHYs'];
  assert.deepEqual([...chunks].filter((name) => !plain.includes(name)), []);

  // JPEG: the blocks before the picture data. E1 to EF hold camera and program data, FE a comment.
  const picture = read(PICTURE);
  assert.equal(picture.readUInt16BE(0), 0xffd8, `${PICTURE} is not a JPEG`);
  const markers = [];
  for (let at = 2; picture[at + 1] !== 0xda; at += picture.readUInt16BE(at + 2) + 2) {
    markers.push(picture[at + 1]);
  }
  const extra = markers.filter((marker) => (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe);
  assert.deepEqual(extra.map((marker) => marker.toString(16)), []);
});

test('every color of the page is a variable', () => {
  const style = html().match(/<style>([\s\S]*?)<\/style>/)?.[1];
  assert.ok(style, 'the page has no style');
  const rules = style.replace(/--[\w-]+\s*:[^;]*;/g, '');
  assert.deepEqual(rules.match(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(/gi) ?? [], []);
});

test('screen readers and phones get what they need', () => {
  const page = html();
  assert.equal(attribute(tags(page, 'html')[0] ?? '', 'lang'), 'en');
  assert.match(page, /<title>[^<]+<\/title>/);
  assert.match(page, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  const pictures = tags(page, 'img');
  assert.ok(pictures.length > 0, 'the page has no picture');
  for (const picture of pictures) {
    assert.ok(attribute(picture, 'alt')?.trim(), `no description: ${picture}`);
  }
});
