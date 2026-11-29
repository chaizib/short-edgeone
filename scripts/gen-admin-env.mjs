/**
 * 生成管理后台所需的两个环境变量值（不输出明文密码）。
 *
 * 用法：ADMIN_PASSWORD='你的强密码' node scripts/gen-admin-env.mjs
 * 或：node scripts/gen-admin-env.mjs '你的强密码'
 *
 * 把输出的两行配置到 EdgeOne 控制台的项目环境变量中，不要提交到仓库。
 */

import { randomBytes, scryptSync } from 'node:crypto';

const password = process.env.ADMIN_PASSWORD || process.argv[2];

if (!password || password.length < 12) {
  console.error('请提供至少 12 位的强密码：ADMIN_PASSWORD=... node scripts/gen-admin-env.mjs');
  process.exit(1);
}

const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password, Buffer.from(salt, 'hex'), 64, {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 32 * 1024 * 1024,
}).toString('hex');

console.log('ADMIN_PASSWORD_RECORD=' + salt + ':' + hash);
console.log('ADMIN_SESSION_SECRET=' + randomBytes(32).toString('hex'));
console.error('请将以上两行配置到 EdgeOne 控制台环境变量；不要写入仓库或聊天记录。');
