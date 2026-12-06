/**
 * Exploration CLI.
 *
 *   npx tsx scripts/call.ts new <name>                      -> create + verify + log in a fresh user, save as .cache-<name>.json
 *   npx tsx scripts/call.ts login-admin                     -> log in as admin, save as .cache-admin.json
 *   npx tsx scripts/call.ts <name> <METHOD> <path> [json]   -> call the API as that saved user
 *   npx tsx scripts/call.ts anon <METHOD> <path> [json]     -> call the API anonymously
 *
 * Prefix json with @ to read it from a file. Multipart: --file field=path[:mime] --field key=value
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ApiClient } from '../src/api';
import { config } from '../src/config';
import { createUser } from '../src/actors';

const [, , who, method, path, ...rest] = process.argv;
const cacheFile = (n: string) => `.cache-${n}.json`;

(async () => {
  const api = await ApiClient.create();

  if (who === 'new') {
    // npx tsx scripts/call.ts new <name> [verified]
    const name = method;
    const u = await createUser(path === 'verified' ? 'verified' : 'registered');
    writeFileSync(cacheFile(name), JSON.stringify({ email: u.email, token: u.token, id: u.id }, null, 2));
    console.log(`created ${path ?? 'registered'} ${u.email} id=${u.id} -> ${cacheFile(name)}`);
    await u.api.dispose();
    return api.dispose();
  }

  if (who === 'login-admin') {
    const r = await api.post('/admin/auth/login', { email: config.adminEmail, password: config.adminPassword });
    writeFileSync(cacheFile('admin'), JSON.stringify({ token: r.body.accessToken, id: r.body.user?.id }, null, 2));
    console.log('admin login', r.status);
    return api.dispose();
  }

  let token: string | undefined;
  if (who !== 'anon') {
    if (!existsSync(cacheFile(who))) throw new Error(`no saved session ${cacheFile(who)}`);
    token = JSON.parse(readFileSync(cacheFile(who), 'utf8')).token;
  }

  let body: any;
  const multipart: Record<string, any> = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--file') {
      const [field, spec] = rest[++i].split('=');
      const [file, mime = 'image/png'] = spec.split(':');
      multipart[field] = { name: file.split(/[\\/]/).pop(), mimeType: mime, buffer: readFileSync(file) };
    } else if (rest[i] === '--field') {
      const [k, ...v] = rest[++i].split('=');
      multipart[k] = v.join('=');
    } else {
      // PowerShell's "Set-Content -Encoding utf8" adds an invisible byte-order mark; strip it.
      const raw = (rest[i].startsWith('@') ? readFileSync(rest[i].slice(1), 'utf8') : rest[i]).replace(/^﻿/, '');
      try {
        body = JSON.parse(raw);
      } catch {
        throw new Error(
          `Not valid JSON: ${raw}\nWindows PowerShell removes the double quotes inside '{"a":1}'. ` +
            'Put the JSON in a file and pass it with @, for example: @body.json',
        );
      }
    }
  }

  const r = await api.call(method.toUpperCase(), path, {
    token: token ?? null,
    body: ['GET', 'HEAD'].includes(method.toUpperCase()) ? undefined : body,
    multipart: Object.keys(multipart).length ? multipart : undefined,
  });
  console.log(`${method.toUpperCase()} ${path} -> ${r.status}`);
  console.log(typeof r.body === 'string' ? r.body.slice(0, 3000) : (process.env.FULL ? JSON.stringify(r.body) : JSON.stringify(r.body, null, 2).slice(0, 6000)));
  await api.dispose();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
